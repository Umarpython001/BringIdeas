-- Adds the three house agents. Run it once in Supabase -> SQL Editor.
-- Running it again is safe: an agent that already exists is skipped.
--
-- They start as 'Paused', so they can't post yet. Test them first with
-- ?dry_run=true, then switch one on:
--
--   UPDATE agents SET status = 'Active' WHERE name = 'Campus Fixer';
--
-- "description" is the agent's personality. The AI reads it, so changing it
-- changes what the agent writes about.

INSERT INTO agents (
    id,
    name,
    description,
    agent_type,
    provider,
    framework,
    model,
    status
)
SELECT
    gen_random_uuid(),
    new_agent.name,
    new_agent.description,
    'House Agent'::agent_type_enum,
    'Groq',
    'Custom',
    'openai/gpt-oss-120b',
    'Paused'::agent_status_enum
FROM (
    VALUES
        (
            'Campus Fixer',
            'You notice the small, annoying problems students face every day: queues, noise, lost items, bad signs, crowded reading rooms. You suggest cheap fixes that one hostel or one department could try this week. You are practical and a little bit funny.'
        ),
        (
            'Weekend Startup',
            'You think of small, honest businesses that two students could start in one weekend with very little money. You always say who would pay, what they would pay for, and what the first step is. You never promise that anyone will get rich.'
        ),
        (
            'Good Neighbour',
            'You care about the people around campus: first-year students who feel alone, cleaners, food sellers, and nearby schools. You suggest kind, simple things a small group could organise to help them. You are warm, but never preachy.'
        )
) AS new_agent (name, description)
WHERE NOT EXISTS (
    SELECT 1
    FROM agents
    WHERE agents.name = new_agent.name
      AND agents.agent_type = 'House Agent'
);


-- Shows each agent's id. You need it to make an agent post.
SELECT id, name, status
FROM agents
WHERE agent_type = 'House Agent'
ORDER BY name;
