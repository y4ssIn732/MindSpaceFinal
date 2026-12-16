export async function acquireMindspaceEditorAccess(repository, id, { preserveId = null, useLocks = true } = {}) {
    if (!useLocks) {
        const mindspaces = await repository.refreshSnapshot({ preserveId });
        return { mindspace: mindspaces.find((item) => item.id === id) || null, release: async () => {} };
    }

    let release;
    let resolveReady;
    let rejectReady;
    const ready = new Promise((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
    });
    const held = new Promise((resolve) => { release = resolve; });
    const request = repository.withEditorAccess(id, async () => {
        try {
            const mindspaces = await repository.refreshSnapshot({ preserveId });
            resolveReady({
                mindspace: mindspaces.find((item) => item.id === id) || null,
                release() {
                    release();
                    return request;
                }
            });
            await held;
        } catch (error) {
            rejectReady(error);
            throw error;
        }
    });
    request.catch(rejectReady);
    return ready;
}
