import { createMindspaceSync } from "./mindspace-sync.js";

export function createWebsiteSync({
    enabled,
    localRepository,
    createAccountRepository,
    isSessionCurrent,
    shouldDeferPull,
    onResult,
    onError
}) {
    let stopped = false;
    let pending = false;
    let running = null;
    let sync = null;
    let accountRepository = null;
    let stopWatching = null;

    function assertActive() {
        if (stopped || !isSessionCurrent()) throw new Error("The MindSpace account session changed.");
    }

    function request() {
        if (!enabled || stopped || !isSessionCurrent()) return Promise.resolve();
        pending = true;
        if (!running) running = Promise.resolve().then(drain);
        return running;
    }

    function watchAccountChanges() {
        if (stopWatching || !accountRepository || typeof accountRepository.watchChanges !== "function") return;
        stopWatching = accountRepository.watchChanges(
            () => { request().catch(onError); },
            (error) => {
                stopWatching?.();
                stopWatching = null;
                if (!stopped && isSessionCurrent()) onError(error);
            }
        );
    }

    async function drain() {
        try {
            while (pending && !stopped && isSessionCurrent()) {
                pending = false;
                try {
                    if (!sync) {
                        accountRepository = await createAccountRepository();
                        assertActive();
                        sync = createMindspaceSync({
                            localRepository,
                            accountRepository,
                            assertActive,
                            shouldDeferPull
                        });
                    }
                    watchAccountChanges();
                    const result = await sync.synchronize();
                    assertActive();
                    onResult(result);
                } catch (error) {
                    if (!stopped && isSessionCurrent()) onError(error);
                }
            }
        } finally {
            running = null;
        }
    }

    return {
        request,
        async inspectConflict(conflict) {
            assertActive();
            if (!enabled || !sync) throw new Error("MindSpace synchronization is not available.");
            return sync.inspectConflict(conflict);
        },
        async resolveConflict(conflict, resolution, versions) {
            assertActive();
            if (!enabled || !sync) throw new Error("MindSpace synchronization is not available.");
            return sync.resolveConflict(conflict, resolution, versions);
        },
        stop() {
            stopped = true;
            pending = false;
            stopWatching?.();
            stopWatching = null;
        }
    };
}
