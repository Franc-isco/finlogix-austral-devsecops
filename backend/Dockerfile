
# Imagen base de Python
FROM python:3.12-slim

# Metadatos de la imagen
LABEL org.opencontainers.image.title="LogixPay-API"
LABEL org.opencontainers.image.description="Backend FinLogix Austral SpA"
LABEL org.opencontainers.image.version="1.0.0"

# Configuracion del entorno Python
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

# Directorio de trabajo
WORKDIR /app

# Crear usuario y grupo sin privilegios root
RUN groupadd --gid 10001 appgroup && \
    useradd --uid 10001 --gid appgroup \
    --no-create-home --shell /usr/sbin/nologin appuser

# Instalar dependencias
COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

# Copiar codigo de la aplicacion
COPY app.py .

# Ejecutar como usuario sin privilegios
USER 10001:10001

# Puerto del Backend
EXPOSE 8000

# Comprobacion de disponibilidad
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3).close()"

# Ejecutar API mediante Gunicorn
CMD ["gunicorn", \
     "--bind", "0.0.0.0:8000", \
     "--workers", "2", \
     "--threads", "2", \
     "--timeout", "30", \
     "--no-control-socket", \
     "--access-logfile", "-", \
     "--error-logfile", "-", \
     "app:app"]
