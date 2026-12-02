#!/bin/sh
# Práctica 11, Paso 7: genera la configuración declarativa de Kong a partir de la plantilla,
# poniendo el secreto HS256 del consumer desde la variable de entorno JWT_SECRET.
#
# Por qué no {vault://env/...}: en Kong 3.6 el campo jwt_secrets.secret no es "referenceable";
# Kong compara la firma contra el texto literal "{vault://env/...}" y responde
# 401 "Invalid signature" incluso a tokens válidos (medido en docs/evidencia-kong.txt).
#
# El archivo generado vive solo dentro del contenedor (/tmp, permisos 600). Nunca se versiona
# ni se copia a la imagen.
set -eu

PLANTILLA="${KONG_PLANTILLA:-/kong/kong.plantilla.yml}"
GENERADO="${KONG_DECLARATIVE_CONFIG:-/tmp/kong.generado.yml}"

if [ -z "${JWT_SECRET:-}" ]; then
  echo "entrypoint-p11: falta la variable de entorno JWT_SECRET (la misma que usa la API)" >&2
  exit 1
fi
if [ "${#JWT_SECRET}" -lt 32 ]; then
  echo "entrypoint-p11: JWT_SECRET debe tener al menos 32 caracteres" >&2
  exit 1
fi
case "$JWT_SECRET" in
  *[!A-Za-z0-9._~+/=-]*)
    echo "entrypoint-p11: JWT_SECRET solo puede tener caracteres base64/base64url" >&2
    exit 1
    ;;
esac

umask 077
# awk lee el secreto de ENVIRON: no aparece en la línea de comandos ni en "ps".
awk '{ gsub(/__JWT_SECRET__/, ENVIRON["JWT_SECRET"]); print }' "$PLANTILLA" > "$GENERADO"
if grep -q "__JWT_SECRET__" "$GENERADO"; then
  echo "entrypoint-p11: no se pudo reemplazar el secreto en $GENERADO" >&2
  exit 1
fi
export KONG_DECLARATIVE_CONFIG="$GENERADO"
unset JWT_SECRET
echo "entrypoint-p11: configuración generada en $GENERADO a partir de $PLANTILLA"

exec /docker-entrypoint.sh "$@"
