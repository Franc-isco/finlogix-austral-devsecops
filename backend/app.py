
import os
import hmac
import logging
from datetime import datetime, timedelta, timezone

import jwt
from flask import Flask, jsonify, request

# Configuracion de la aplicacion
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024

# Configuracion de registros
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s"
)

logger = logging.getLogger("LogixPay-API")

# Credenciales y secretos externos
API_USERNAME = os.environ["API_USERNAME"]
API_PASSWORD = os.environ["API_PASSWORD"]
JWT_SECRET = os.environ["JWT_SECRET"]

JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_MINUTES = 15
JWT_ISSUER = "finlogix-austral"
JWT_AUDIENCE = "logixportal"

if len(JWT_SECRET.encode("utf-8")) < 32:
    raise RuntimeError("La clave JWT debe tener al menos 32 bytes.")

if not API_USERNAME or not API_PASSWORD:
    raise RuntimeError("Credenciales de autenticacion no configuradas.")

# Datos ficticios para demostracion academica
LIQUIDACIONES = [
    {
        "id": "LQ-001",
        "transportista": "Transportes Sur",
        "fecha": "2026-12-01",
        "monto": 950000,
        "estado": "Pagado"
    },
    {
        "id": "LQ-002",
        "transportista": "Carga Austral",
        "fecha": "2026-12-03",
        "monto": 1200000,
        "estado": "Pendiente"
    },
    {
        "id": "LQ-003",
        "transportista": "Logistica Andina",
        "fecha": "2026-12-05",
        "monto": 850000,
        "estado": "Pagado"
    },
    {
        "id": "LQ-004",
        "transportista": "Transportes Patagonia",
        "fecha": "2026-12-08",
        "monto": 1100000,
        "estado": "Pendiente"
    },
    {
        "id": "LQ-005",
        "transportista": "Distribuciones Araucania",
        "fecha": "2026-12-10",
        "monto": 750000,
        "estado": "Pagado"
    }
]


# Encabezados de seguridad
@app.after_request
def security_headers(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"

    return response


# Endpoint de disponibilidad
@app.get("/health")
def health():
    return jsonify({
        "status": "healthy",
        "service": "LogixPay-API",
        "version": "1.0.0"
    }), 200


# Endpoint de autenticacion
@app.post("/api/v1/auth/login")
def login():

    if not request.is_json:
        return jsonify({
            "error": "Se requiere contenido JSON."
        }), 415

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Solicitud invalida."
        }), 400

    username = data.get("username")
    password = data.get("password")

    if not isinstance(username, str) or not isinstance(password, str):
        return jsonify({
            "error": "Credenciales invalidas."
        }), 400

    if not username or not password:
        return jsonify({
            "error": "Campos obligatorios."
        }), 400

    if len(username) > 100 or len(password) > 256:
        return jsonify({
            "error": "Solicitud invalida."
        }), 400

    # Comparacion segura de credenciales
    valid_username = hmac.compare_digest(
        username.encode("utf-8"),
        API_USERNAME.encode("utf-8")
    )

    valid_password = hmac.compare_digest(
        password.encode("utf-8"),
        API_PASSWORD.encode("utf-8")
    )

    if not (valid_username and valid_password):

        logger.warning("AUTH_FAILURE: intento de acceso rechazado")

        return jsonify({
            "error": "Usuario o contrasena incorrectos."
        }), 401

    # Generacion de token JWT
    now = datetime.now(timezone.utc)

    payload = {
        "sub": API_USERNAME,
        "role": "consulta",
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
        "iat": now,
        "exp": now + timedelta(
            minutes=JWT_EXPIRATION_MINUTES
        )
    }

    token = jwt.encode(
        payload,
        JWT_SECRET,
        algorithm=JWT_ALGORITHM
    )

    logger.info("AUTH_SUCCESS: autenticacion exitosa")

    return jsonify({
        "access_token": token,
        "token_type": "Bearer",
        "expires_in": JWT_EXPIRATION_MINUTES * 60
    }), 200


# Validacion del token JWT
def validate_token():

    authorization = request.headers.get(
        "Authorization", ""
    )

    parts = authorization.split()

    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None

    token = parts[1]

    try:
        payload = jwt.decode(
            token,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM],
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
            options={
                "require": [
                    "exp",
                    "iat",
                    "sub",
                    "iss",
                    "aud"
                ]
            }
        )

        if payload.get("sub") != API_USERNAME:
            return None

        return payload

    except jwt.ExpiredSignatureError:

        logger.warning("AUTH_DENIED: token expirado")
        return None

    except jwt.InvalidTokenError:

        logger.warning("AUTH_DENIED: token invalido")
        return None


# Endpoint protegido de liquidaciones
@app.get("/api/v1/liquidaciones")
def get_liquidaciones():

    payload = validate_token()

    if payload is None:

        logger.warning("ACCESS_DENIED: solicitud no autenticada")

        return jsonify({
            "error": "Autenticacion requerida."
        }), 401

    if payload.get("role") != "consulta":

        logger.warning("ACCESS_DENIED: permisos insuficientes")

        return jsonify({
            "error": "Permisos insuficientes."
        }), 403

    logger.info("ACCESS_GRANTED: consulta de liquidaciones")

    return jsonify({
        "liquidaciones": LIQUIDACIONES,
        "total": len(LIQUIDACIONES)
    }), 200


# Manejo de errores HTTP
@app.errorhandler(404)
def not_found(error):
    return jsonify({
        "error": "Recurso no encontrado."
    }), 404


@app.errorhandler(405)
def method_not_allowed(error):
    return jsonify({
        "error": "Metodo no permitido."
    }), 405


@app.errorhandler(413)
def payload_too_large(error):
    return jsonify({
        "error": "Solicitud demasiado grande."
    }), 413


@app.errorhandler(500)
def internal_error(error):

    logger.error("INTERNAL_ERROR: error del servicio")

    return jsonify({
        "error": "Error interno del servicio."
    }), 500
