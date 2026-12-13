from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import clear_session_cookie, current_user, require_same_origin, set_session_cookie
from app.core.config import Settings, get_settings
from app.core.ratelimit import client_ip
from app.core.db import get_session
from app.modules.identity import service
from app.modules.identity.models import User
from app.modules.identity.schemas import LoginRequest, MeResponse, RegisterRequest

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=MeResponse, dependencies=[Depends(require_same_origin)])
async def login(
    body: LoginRequest,
    response: Response,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> User:
    user = await service.authenticate(session, body.email, body.password)
    set_session_cookie(response, user.id, settings)
    return user


@router.post(
    "/register",
    response_model=MeResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_same_origin)],
)
async def register(
    body: RegisterRequest,
    request: Request,
    response: Response,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> User:
    """Create a Real Account and sign it in (AD-6, amended 2026-12-13: open signup)."""
    user = await service.register(session, body.email, body.password, client_ip(request))
    set_session_cookie(response, user.id, settings)
    return user


@router.post("/demo", response_model=MeResponse, dependencies=[Depends(require_same_origin)])
async def demo(
    response: Response,
    session: AsyncSession = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> User:
    user = await service.demo_user(session)
    set_session_cookie(response, user.id, settings)
    return user


@router.get("/me", response_model=MeResponse)
async def me(user: User = Depends(current_user)) -> User:
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT, dependencies=[Depends(require_same_origin)])
async def logout(response: Response, settings: Settings = Depends(get_settings)) -> Response:
    clear_session_cookie(response, settings)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
