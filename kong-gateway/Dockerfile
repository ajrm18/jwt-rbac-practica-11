# Kong de la Practica 11 para Render. La imagen NO contiene el secreto: solo la plantilla.
# Al arrancar, entrypoint.sh genera /tmp/kong.generado.yml con la variable JWT_SECRET del servicio.
FROM kong:3.6
COPY kong.cloud.yml /kong/kong.plantilla.yml
COPY entrypoint.sh /entrypoint-p11.sh
ENV KONG_DATABASE=off \
    KONG_PLANTILLA=/kong/kong.plantilla.yml \
    KONG_DECLARATIVE_CONFIG=/tmp/kong.generado.yml
# Se invoca con sh para no depender del bit de ejecucion (el repo se edita en Windows).
ENTRYPOINT ["/bin/sh", "/entrypoint-p11.sh"]
CMD ["kong", "docker-start"]
