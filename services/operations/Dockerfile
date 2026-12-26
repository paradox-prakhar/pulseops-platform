FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
RUN pip install --no-cache-dir --require-hashes -r requirements.txt
COPY *.py *.html *.css *.js ./
USER 10001:10001
CMD ["uvicorn","main:app","--host","0.0.0.0","--port","8080","--no-access-log","--no-proxy-headers"]
