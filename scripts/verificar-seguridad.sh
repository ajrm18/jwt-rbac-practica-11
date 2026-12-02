#!/usr/bin/env bash
# Práctica 11: 11 comprobaciones PASS/FAIL de JWT + RBAC contra la API y contra Kong.
#
# Uso:
#   export ADMIN_PASSWORD=... VIEWER_PASSWORD=...      (nunca se escriben en el repo)
#   bash scripts/verificar-seguridad.sh [URL_API] [URL_KONG]
#   Local: bash scripts/verificar-seguridad.sh http://localhost:3011/api/v1 http://localhost:8010
#   Nube:  bash scripts/verificar-seguridad.sh https://ajrm18-p11-productos-api.onrender.com/api/v1 https://ajrm18-p11-kong.onrender.com
#
# Requiere curl y node (para decodificar el token sin librerías). No necesita JWT_SECRET:
# los tokens manipulados se fabrican a partir de un token real.
set -u

API="${1:-http://localhost:3011/api/v1}"
KONG="${2:-http://localhost:8010}"
API="${API%/}"
KONG="${KONG%/}"
# Carpeta temporal: mktemp -d en Linux/CI; en algunos Git Bash de Windows /tmp no existe.
TMP="$(mktemp -d 2>/dev/null || mktemp -d "${TEMP:-.}/p11-verificar.XXXXXX" 2>/dev/null)"
if [ -z "$TMP" ] || [ ! -d "$TMP" ]; then echo "No se pudo crear una carpeta temporal" >&2; exit 2; fi
trap 'rm -rf "$TMP"' EXIT

if [ -z "${ADMIN_PASSWORD:-}" ] || [ -z "${VIEWER_PASSWORD:-}" ]; then
  echo "Faltan las variables de entorno ADMIN_PASSWORD y VIEWER_PASSWORD" >&2
  exit 2
fi

PASS=0
FAIL=0
resultado() { # $1 numero, $2 descripcion, $3 0=ok, $4 detalle
  if [ "$3" -eq 0 ]; then
    PASS=$((PASS + 1)); printf 'PASS %2s  %s  (%s)\n' "$1" "$2" "$4"
  else
    FAIL=$((FAIL + 1)); printf 'FAIL %2s  %s  (%s)\n' "$1" "$2" "$4"
  fi
}
# Hace una peticion; deja cuerpo en $TMP/cuerpo y cabeceras en $TMP/cab; imprime el codigo HTTP.
pedir() {
  local c
  : > "$TMP/cab"; : > "$TMP/cuerpo"
  c=$(curl -s -m 100 -D "$TMP/cab" -o "$TMP/cuerpo" -w '%{http_code}' "$@" 2>/dev/null)
  # curl escribe 000 si no hubo respuesta; si ni siquiera arranco, tambien se devuelve 000.
  printf '%s\n' "${c:-000}"
}
cuerpo_login() { # $1 email, $2 password (se pasan por argv a node, no por la linea de curl)
  node -e 'process.stdout.write(JSON.stringify({email:process.argv[1],password:process.argv[2]}))' "$1" "$2" > "$TMP/login.json"
}
login() { # $1 email, $2 password -> codigo
  cuerpo_login "$1" "$2"
  pedir -X POST "$API/auth/login" -H 'Content-Type: application/json' --data-binary "@$TMP/login.json"
}
# Variantes manipuladas a partir de un token valido (mismo criterio que scripts/tokens-manipulados.mjs).
manipular() { # $1 token, $2 variante
  node -e '
    const [t, v] = process.argv.slice(1);
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const [h, p, f] = t.split(".");
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
    if (v === "firma") { const i = Math.floor(f.length / 2); process.stdout.write(`${h}.${p}.${f.slice(0, i)}${A[A.indexOf(f[i]) ^ 32]}${f.slice(i + 1)}`); }
    if (v === "admin") { const d = JSON.parse(Buffer.from(p, "base64url")); d.rol = "admin"; process.stdout.write(`${h}.${b64(d)}.${f}`); }
    if (v === "none") process.stdout.write(`${b64({ alg: "none", typ: "JWT" })}.${p}.`);
  ' "$1" "$2"
}

echo "API:  $API"
echo "Kong: $KONG"
echo

# 1. Health publico
c=$(pedir "$API/health")
[ "$c" = 200 ]; resultado 1 "GET /health es publico (sin token)" $? "HTTP $c"

# 2. Lista sin token
c=$(pedir "$API/productos")
[ "$c" = 401 ]; resultado 2 "GET /productos sin token -> 401" $? "HTTP $c"

# 3. Login fallido: mismo 401 y mismo mensaje para clave incorrecta y usuario inexistente
c1=$(login admin@curso.edu "clave-incorrecta-$$"); b1=$(cat "$TMP/cuerpo")
c2=$(login "nadie-$$@curso.edu" "clave-incorrecta-$$"); b2=$(cat "$TMP/cuerpo")
[ "$c1" = 401 ] && [ "$c2" = 401 ] && [ "$b1" = "$b2" ] && printf '%s' "$b1" | grep -q 'Credenciales inválidas'
resultado 3 "Login fallido: 401 'Credenciales inválidas' identico en los dos casos" $? "HTTP $c1 / $c2"

# 4. Login correcto de viewer: solo access_token, HS256, 15 min, iss
c=$(login viewer@curso.edu "$VIEWER_PASSWORD")
TV=$(node -e 'try{const d=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(d.access_token||"")}catch{}' "$TMP/cuerpo")
detalle=$(node -e '
  const fs = require("fs"); const d = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  const [h, p] = (d.access_token || "..").split(".");
  const cab = JSON.parse(Buffer.from(h, "base64url")); const pl = JSON.parse(Buffer.from(p, "base64url"));
  const ok = Object.keys(d).join() === "access_token" && cab.alg === "HS256" && pl.exp - pl.iat === 900 && pl.rol === "viewer" && !!pl.iss && Number.isInteger(pl.sub);
  process.stdout.write(`${ok ? "ok" : "mal"} claves=${Object.keys(d).join()} alg=${cab.alg} exp-iat=${pl.exp - pl.iat} iss=${pl.iss}`);
' "$TMP/cuerpo" 2>/dev/null || echo "mal")
[ "$c" = 200 ] && [ "${detalle%% *}" = ok ]; resultado 4 "Login viewer: solo access_token, HS256, 15 min, iss" $? "HTTP $c ${detalle#* }"

cuerpo_login admin@curso.edu "$ADMIN_PASSWORD"
TA=$(curl -s -m 100 -X POST "$API/auth/login" -H 'Content-Type: application/json' --data-binary "@$TMP/login.json" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{process.stdout.write(JSON.parse(d).access_token||"")}catch{}})')

# 5. Viewer puede leer
c=$(pedir "$API/productos" -H "Authorization: Bearer $TV")
[ "$c" = 200 ]; resultado 5 "GET /productos con token de viewer -> 200" $? "HTTP $c"

# 6-8. Tokens manipulados
c=$(pedir "$API/productos" -H "Authorization: Bearer $(manipular "$TV" firma)")
[ "$c" = 401 ]; resultado 6 "Firma alterada (caracter del medio) -> 401" $? "HTTP $c"
c=$(pedir "$API/productos" -H "Authorization: Bearer $(manipular "$TV" admin)")
[ "$c" = 401 ]; resultado 7 "Payload cambiado a rol admin con la firma original -> 401" $? "HTTP $c"
c=$(pedir "$API/productos" -H "Authorization: Bearer $(manipular "$TV" none)")
[ "$c" = 401 ]; resultado 8 "Token con alg none -> 401" $? "HTTP $c"

# 9. RBAC: viewer no puede crear
c=$(pedir -X POST "$API/productos" -H "Authorization: Bearer $TV" -H 'Content-Type: application/json' --data-binary '{"nombre":"no-se-crea","precio":1,"stock":1,"categoria":"OTROS"}')
[ "$c" = 403 ]; resultado 9 "POST /productos con viewer -> 403" $? "HTTP $c"

# 10. Admin pasa los guards y el pipe de validacion sigue activo (400, no se crea nada)
c=$(pedir -X POST "$API/productos" -H "Authorization: Bearer $TA" -H 'Content-Type: application/json' --data-binary '{"nombre":""}')
[ "$c" = 400 ]; resultado 10 "POST /productos con admin y cuerpo invalido -> 400 (pasa RBAC, valida el pipe)" $? "HTTP $c"

# 11. Kong: rechaza sin token en el borde (Server: kong) y deja pasar un token valido
# En Render, Cloudflare reescribe "Server" y deja el original en "x-render-origin-server".
# X-Kong-Response-Latency solo aparece cuando la respuesta la genera Kong (no la API).
c1=$(pedir "$KONG/productos")
srv=$(grep -iE '^(x-render-origin-server|server):' "$TMP/cab" | tr -d '\r' | grep -io 'kong[^ ]*' | head -1)
propia=$(grep -ic '^x-kong-response-latency:' "$TMP/cab")
c2=$(pedir "$KONG/productos" -H "Authorization: Bearer $TV")
[ "$c1" = 401 ] && [ -n "$srv" ] && [ "$propia" -ge 1 ] && [ "$c2" = 200 ]
resultado 11 "Kong: sin token 401 generado por Kong; con token valido 200" $? "HTTP $c1 origen=${srv:-?} X-Kong-Response-Latency=$propia / HTTP $c2"

echo
echo "Resultado: $PASS PASS, $FAIL FAIL de 11"
[ "$FAIL" -eq 0 ]
