from fastapi import ( 
    APIRouter, 
)

from .routes.users import user_router
from .routes.ideas import idea_router
from .routes.health_check import health_router
from .routes.house_agents import house_agent_router

router = APIRouter(
    prefix="/api/v1",
)


router.include_router(user_router)
router.include_router(health_router)
router.include_router(idea_router)
router.include_router(house_agent_router)
