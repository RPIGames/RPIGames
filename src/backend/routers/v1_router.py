from fastapi import APIRouter

from models.response import StatusResponse

from .v1 import lobby, user, websocket

router = APIRouter()

router.include_router(user.router)
router.include_router(lobby.router)
router.include_router(websocket.router)

@router.get("/status")
def check_status() -> StatusResponse:
    return StatusResponse(status="Working")
