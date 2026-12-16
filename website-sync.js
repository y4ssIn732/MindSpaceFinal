import { createMindspaceSync } from "./mindspace-sync.js";
import { createPrivateMindspaceSync } from "./mindspace-private-sync.js";

export function createWebsiteSync({
    enabled,
    localRepository,
    createAccountRepository,
    createPrivateAccountRepository = null,
    isSessionCurrent,
    shouldDeferPull,
    onResult,
    onError
}) {
    let stopped = false;
    let pending = false;
    let running = null;
    let sync = null;
    let privateSync = null;
    let accountRepository = null;
    let privateAccountRepository = null;
    const stopWatchers = new Set();
    const watchedRepositories = new Set();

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
        for (const repository of [accountRepository, privateAccountRepository]) {
            if (!repository || watchedRepositories.has(repository) ||
                typeof repository.watchChanges !== "function") continue;
            let stop = null;
            stop = repository.watchChanges(
                () => { request().catch(onError); },
                (error) => {
                    stopWatchers.delete(stop);
                    watchedRepositories.delete(repository);
                    stop();
                    if (!stopped && isSessionCurrent()) onError(error);
                }
            );
            watchedRepositories.add(repository);
            stopWatchers.add(stop);
        }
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
                    if (createPrivateAccountRepository && !privateSync) {
                        privateAccountRepository = await createPrivateAccountRepository();
                        assertActive();
                        privateSync = createPrivateMindspaceSync({
                            localRepository,
                            accountRepository: privateAccountRepository,
                            assertActive,
                            shouldDeferPull
                        });
                    }
                    watchAccountChanges();
                    const publicResult = await sync.synchronize();
                    const privateResult = privateSync
                        ? await privateSync.synchronize()
                        : { conflicts: [], retryIds: [] };
                    assertActive();
                    const result = {
                        conflicts: [...publicResult.conflicts, ...privateResult.conflicts],
                        retryIds: [...new Set([...publicResult.retryIds, ...privateResult.retryIds])],
                        ...(publicResult.deferredIds?.length || privateResult.deferredIds?.length
                            ? {
                                deferredIds: [...new Set([
                                    ...(publicResult.deferredIds || []),
                                    ...(privateResult.deferredIds || [])
                                ])]
                            }
                            : {})
                    };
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
            return conflict.scope === "private" && privateSync
                ? privateSync.inspectConflict(conflict)
                : sync.inspectConflict(conflict);
        },
        async resolveConflict(conflict, resolution, versions) {
            assertActive();
            if (!enabled || !sync) throw new Error("MindSpace synchronization is not available.");
            return conflict.scope === "private" && privateSync
                ? privateSync.resolveConflict(conflict, resolution, versions)
                : sync.resolveConflict(conflict, resolution, versions);
        },
        stop() {
            stopped = true;
            pending = false;
            stopWatchers.forEach((stop) => stop());
            stopWatchers.clear();
            watchedRepositories.clear();
        }
    };
}
