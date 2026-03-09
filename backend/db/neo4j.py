from neo4j import AsyncGraphDatabase, AsyncDriver
from config import get_settings

_driver: AsyncDriver | None = None


async def get_neo4j_driver() -> AsyncDriver:
    global _driver
    if _driver is None:
        settings = get_settings()
        _driver = AsyncGraphDatabase.driver(
            settings.neo4j_uri,
            auth=(settings.neo4j_username, settings.neo4j_password),
        )
    return _driver


async def close_neo4j_driver():
    global _driver
    if _driver is not None:
        await _driver.close()
        _driver = None


async def run_query(query: str, parameters: dict | None = None) -> list[dict]:
    driver = await get_neo4j_driver()
    async with driver.session() as session:
        result = await session.run(query, parameters or {})
        return [record.data() async for record in result]


async def run_write(query: str, parameters: dict | None = None):
    driver = await get_neo4j_driver()
    async with driver.session() as session:
        await session.run(query, parameters or {})
