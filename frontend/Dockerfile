
# Imagen base Nginx sin privilegios root
FROM nginxinc/nginx-unprivileged:stable-alpine

# Actualizar paquetes del sistema durante la construccion

USER root

# Eliminar modulos innecesarios de Nginx
RUN apk del \
    nginx-module-geoip \
    nginx-module-image-filter \
    nginx-module-njs \
    nginx-module-xslt

# Actualizar paquetes y corregir vulnerabilidades
RUN apk upgrade --no-cache && \
    apk add --no-cache nginx=1.30.9-r0


# Metadatos de la imagen
LABEL org.opencontainers.image.title="LogixPortal"
LABEL org.opencontainers.image.description="Frontend FinLogix Austral SpA"
LABEL org.opencontainers.image.version="1.0.0"

# Copiar configuracion segura de Nginx
COPY --chown=101:101 nginx.conf /etc/nginx/conf.d/default.conf

# Copiar archivos del portal
COPY --chown=101:101 index.html /usr/share/nginx/html/index.html
COPY --chown=101:101 styles.css /usr/share/nginx/html/styles.css
COPY --chown=101:101 app.js /usr/share/nginx/html/app.js

# Ejecutar como usuario sin privilegios
USER 101:101

# Puerto del servicio
EXPOSE 8080

# Comprobacion de disponibilidad
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/frontend-health || exit 1

# Iniciar Nginx
CMD ["nginx", "-g", "daemon off;"]
