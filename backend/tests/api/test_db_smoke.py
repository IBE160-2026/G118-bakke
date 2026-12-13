from sqlalchemy import text


async def test_test_database_is_reachable(session):
    db = (await session.execute(text("SELECT current_database()"))).scalar_one()
    assert db == "barneloggen_test"


async def test_committed_changes_are_rolled_back(engine):
    """A commit inside a test only releases a savepoint; the outer transaction is undone."""
    from sqlalchemy.ext.asyncio import AsyncSession

    async with engine.connect() as conn:
        outer = await conn.begin()
        async with AsyncSession(bind=conn, join_transaction_mode="create_savepoint") as sess:
            await sess.execute(text("CREATE TABLE t_rollback (v int)"))
            await sess.execute(text("INSERT INTO t_rollback VALUES (1)"))
            await sess.commit()
            assert (await sess.execute(text("SELECT count(*) FROM t_rollback"))).scalar_one() == 1
        await outer.rollback()

    async with engine.connect() as conn:
        assert (await conn.execute(text("SELECT to_regclass('t_rollback')"))).scalar_one() is None
