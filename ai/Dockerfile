FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py gateway.py retrieval.py workflow.py ./
USER 10001
ENV PYTHONDONTWRITEBYTECODE=1
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8901","--no-access-log"]
