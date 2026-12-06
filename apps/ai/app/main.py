from fastapi import FastAPI

app = FastAPI(
    title="AI Customer Support Quality Platform",
    description="AI services for customer support quality and compliance evaluation.",
    version="1.0.0"
)


@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "ai-service",
        "version": "1.0.0"
    }


@app.get("/")
async def root():
    return {
        "message": "AI Customer Support Quality Platform API"
    }