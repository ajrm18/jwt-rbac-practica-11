# Práctica 11: 11 comprobaciones PASS/FAIL de JWT + RBAC contra la API y contra Kong (Windows PowerShell 5.1+).
#
# Uso (las contraseñas solo por variable de entorno, nunca en el repo):
#   $env:ADMIN_PASSWORD = '...'; $env:VIEWER_PASSWORD = '...'
#   .\scripts\verificar-seguridad.ps1 -Api http://localhost:3011/api/v1 -Kong http://localhost:8010
#   .\scripts\verificar-seguridad.ps1 -Api https://ajrm18-p11-productos-api.onrender.com/api/v1 -Kong https://ajrm18-p11-kong.onrender.com
#
# Usa curl.exe (no el alias curl de PowerShell). No necesita JWT_SECRET: los tokens manipulados
# se fabrican a partir de un token real.
param(
  [string]$Api = 'http://localhost:3011/api/v1',
  [string]$Kong = 'http://localhost:8010'
)

$ErrorActionPreference = 'Stop'
$Api = $Api.TrimEnd('/')
$Kong = $Kong.TrimEnd('/')

if (-not $env:ADMIN_PASSWORD -or -not $env:VIEWER_PASSWORD) {
  Write-Host 'Faltan las variables de entorno ADMIN_PASSWORD y VIEWER_PASSWORD'
  exit 2
}

$tmp = Join-Path ([IO.Path]::GetTempPath()) ("p11-verificar-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
$cuerpo = Join-Path $tmp 'cuerpo.txt'
$cabeceras = Join-Path $tmp 'cabeceras.txt'
$json = Join-Path $tmp 'peticion.json'
$utf8 = New-Object System.Text.UTF8Encoding($false)
$script:pass = 0
$script:fail = 0

function Write-Resultado([int]$Numero, [string]$Descripcion, [bool]$Ok, [string]$Detalle) {
  if ($Ok) { $script:pass++; $estado = 'PASS' } else { $script:fail++; $estado = 'FAIL' }
  Write-Host ('{0} {1,2}  {2}  ({3})' -f $estado, $Numero, $Descripcion, $Detalle)
}

# Hace la petición con curl.exe; deja cuerpo y cabeceras en archivos y devuelve el código HTTP.
function Invoke-Peticion([string[]]$Argumentos) {
  $codigo = & curl.exe -s -m 100 -D $cabeceras -o $cuerpo -w '%{http_code}' @Argumentos 2>$null
  if (-not $codigo) { return '000' }
  return [string]$codigo
}

function Get-Cuerpo { if (Test-Path $cuerpo) { return [IO.File]::ReadAllText($cuerpo, $utf8) } else { return '' } }

function Set-Json([hashtable]$Datos) {
  [IO.File]::WriteAllText($json, ($Datos | ConvertTo-Json -Compress), $utf8)
}

function Invoke-Login([string]$Email, [string]$Password) {
  Set-Json @{ email = $Email; password = $Password }
  return Invoke-Peticion @('-X', 'POST', "$Api/auth/login", '-H', 'Content-Type: application/json', '--data-binary', "@$json")
}

function ConvertFrom-Base64Url([string]$Texto) {
  $t = $Texto.Replace('-', '+').Replace('_', '/')
  switch ($t.Length % 4) { 2 { $t += '==' } 3 { $t += '=' } }
  return $utf8.GetString([Convert]::FromBase64String($t))
}

function ConvertTo-Base64Url([string]$Texto) {
  return [Convert]::ToBase64String($utf8.GetBytes($Texto)).TrimEnd('=').Replace('+', '-').Replace('/', '_')
}

function Get-TokenManipulado([string]$Token, [string]$Variante) {
  $partes = $Token.Split('.')
  $alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  switch ($Variante) {
    'firma' {
      $f = $partes[2]; $i = [int][Math]::Floor($f.Length / 2)
      $nuevo = $alfabeto[$alfabeto.IndexOf($f[$i]) -bxor 32]
      return "$($partes[0]).$($partes[1]).$($f.Substring(0, $i))$nuevo$($f.Substring($i + 1))"
    }
    'admin' {
      $datos = ConvertFrom-Base64Url $partes[1] | ConvertFrom-Json
      $datos.rol = 'admin'
      return "$($partes[0]).$(ConvertTo-Base64Url ($datos | ConvertTo-Json -Compress)).$($partes[2])"
    }
    'none' {
      return "$(ConvertTo-Base64Url '{"alg":"none","typ":"JWT"}').$($partes[1])."
    }
  }
}

function Get-Token([string]$Email, [string]$Password) {
  $c = Invoke-Login $Email $Password
  if ($c -ne '200') { return '' }
  return (Get-Cuerpo | ConvertFrom-Json).access_token
}

try {
  Write-Host "API:  $Api"
  Write-Host "Kong: $Kong"
  Write-Host ''

  # 1. Health público
  $c = Invoke-Peticion @("$Api/health")
  Write-Resultado 1 'GET /health es publico (sin token)' ($c -eq '200') "HTTP $c"

  # 2. Lista sin token
  $c = Invoke-Peticion @("$Api/productos")
  Write-Resultado 2 'GET /productos sin token -> 401' ($c -eq '401') "HTTP $c"

  # 3. Login fallido: mismo 401 y mismo mensaje en los dos casos
  $c1 = Invoke-Login 'admin@curso.edu' "clave-incorrecta-$PID"; $b1 = Get-Cuerpo
  $c2 = Invoke-Login "nadie-$PID@curso.edu" "clave-incorrecta-$PID"; $b2 = Get-Cuerpo
  $ok = ($c1 -eq '401') -and ($c2 -eq '401') -and ($b1 -eq $b2) -and ($b1 -match 'Credenciales inv')
  Write-Resultado 3 "Login fallido: 401 'Credenciales invalidas' identico en los dos casos" $ok "HTTP $c1 / $c2"

  # 4. Login viewer: solo access_token, HS256, 15 min, iss
  $c = Invoke-Login 'viewer@curso.edu' $env:VIEWER_PASSWORD
  $ok = $false; $detalle = "HTTP $c"; $tv = ''
  if ($c -eq '200') {
    $datos = Get-Cuerpo | ConvertFrom-Json
    $claves = ($datos.PSObject.Properties | ForEach-Object { $_.Name }) -join ','
    $tv = $datos.access_token
    $p = $tv.Split('.')
    $cab = ConvertFrom-Base64Url $p[0] | ConvertFrom-Json
    $pl = ConvertFrom-Base64Url $p[1] | ConvertFrom-Json
    $ok = ($claves -eq 'access_token') -and ($cab.alg -eq 'HS256') -and (($pl.exp - $pl.iat) -eq 900) -and ($pl.rol -eq 'viewer') -and [bool]$pl.iss
    $detalle = "HTTP $c claves=$claves alg=$($cab.alg) exp-iat=$($pl.exp - $pl.iat) iss=$($pl.iss)"
  }
  Write-Resultado 4 'Login viewer: solo access_token, HS256, 15 min, iss' $ok $detalle

  $ta = Get-Token 'admin@curso.edu' $env:ADMIN_PASSWORD

  # 5. Viewer puede leer
  $c = Invoke-Peticion @("$Api/productos", '-H', "Authorization: Bearer $tv")
  Write-Resultado 5 'GET /productos con token de viewer -> 200' ($c -eq '200') "HTTP $c"

  # 6-8. Tokens manipulados
  $c = Invoke-Peticion @("$Api/productos", '-H', "Authorization: Bearer $(Get-TokenManipulado $tv 'firma')")
  Write-Resultado 6 'Firma alterada (caracter del medio) -> 401' ($c -eq '401') "HTTP $c"
  $c = Invoke-Peticion @("$Api/productos", '-H', "Authorization: Bearer $(Get-TokenManipulado $tv 'admin')")
  Write-Resultado 7 'Payload cambiado a rol admin con la firma original -> 401' ($c -eq '401') "HTTP $c"
  $c = Invoke-Peticion @("$Api/productos", '-H', "Authorization: Bearer $(Get-TokenManipulado $tv 'none')")
  Write-Resultado 8 'Token con alg none -> 401' ($c -eq '401') "HTTP $c"

  # 9. RBAC: viewer no puede crear
  Set-Json @{ nombre = 'no-se-crea'; precio = 1; stock = 1; categoria = 'OTROS' }
  $c = Invoke-Peticion @('-X', 'POST', "$Api/productos", '-H', "Authorization: Bearer $tv", '-H', 'Content-Type: application/json', '--data-binary', "@$json")
  Write-Resultado 9 'POST /productos con viewer -> 403' ($c -eq '403') "HTTP $c"

  # 10. Admin pasa los guards y el pipe sigue validando (400, no se crea nada)
  Set-Json @{ nombre = '' }
  $c = Invoke-Peticion @('-X', 'POST', "$Api/productos", '-H', "Authorization: Bearer $ta", '-H', 'Content-Type: application/json', '--data-binary', "@$json")
  Write-Resultado 10 'POST /productos con admin y cuerpo invalido -> 400 (pasa RBAC, valida el pipe)' ($c -eq '400') "HTTP $c"

  # 11. Kong: 401 en el borde sin token (Server: kong) y 200 con token válido
  # En Render, Cloudflare reescribe "Server" y deja el original en "x-render-origin-server".
  # X-Kong-Response-Latency solo aparece cuando la respuesta la genera Kong (no la API).
  $c1 = Invoke-Peticion @("$Kong/productos")
  $lineas = Get-Content $cabeceras
  $origen = ($lineas | Where-Object { $_ -match '^(x-render-origin-server|server):\s*kong' } | Select-Object -First 1) -replace '^[^:]+:\s*', ''
  $propia = @($lineas | Where-Object { $_ -match '^x-kong-response-latency:' }).Count
  $c2 = Invoke-Peticion @("$Kong/productos", '-H', "Authorization: Bearer $tv")
  $ok = ($c1 -eq '401') -and [bool]$origen -and ($propia -ge 1) -and ($c2 -eq '200')
  Write-Resultado 11 'Kong: sin token 401 generado por Kong; con token valido 200' $ok "HTTP $c1 origen=$origen X-Kong-Response-Latency=$propia / HTTP $c2"

  Write-Host ''
  Write-Host "Resultado: $($script:pass) PASS, $($script:fail) FAIL de 11"
}
finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}

if ($script:fail -gt 0) { exit 1 } else { exit 0 }
