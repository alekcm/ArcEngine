import assert from 'node:assert/strict';

/** Resolve setup/prompt chains deterministically, failing instead of silently looping on a rejected answer. */
export function resolvePrompts(state, apply, { limit = 64 } = {}) {
    for (let n = 0; state.prompt && n < limit; n++) {
        const prompt = state.prompt;
        let command;
        if (prompt.kind === 'choice') {
            const option = (prompt.options || []).find((item) => !item.disabled);
            assert.ok(option, `prompt has no enabled choice: ${prompt.title || prompt.ui || prompt.op}`);
            command = { t: 'answer', choice: option.id };
        } else if (prompt.kind === 'cards' || prompt.kind === 'dice') {
            const count = Number.isInteger(prompt.min) ? prompt.min : 0;
            command = { t: 'answer', ids: (prompt.ids || []).slice(0, count) };
        } else {
            assert.fail(`unsupported prompt kind: ${prompt.kind}`);
        }
        const result = apply(state, prompt.seat, command);
        assert.ok(result && result.ok, `prompt answer rejected (${prompt.title || prompt.ui || prompt.op}): ${result && result.err}`);
    }
    assert.equal(state.prompt, null, `prompt chain exceeded ${limit} answers`);
}
