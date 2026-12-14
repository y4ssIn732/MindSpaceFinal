import { LocalMindspacesChangedError } from "./mindspace-repository.js";

export class AccountSessionChangedError extends Error {
    constructor() {
        super("The signed-in account changed. Sign in again before retrying.");
        this.name = "AccountSessionChangedError";
    }
}

function publicMindspaces(mindspaces) {
    return mindspaces.filter((mindspace) => {
        if (mindspace.private !== undefined && typeof mindspace.private !== "boolean") {
            throw new TypeError("A MindSpace has an invalid privacy setting.");
        }
        return mindspace.private !== true;
    });
}

function assertCurrentAccount(isCurrentAccount) {
    if (!isCurrentAccount()) throw new AccountSessionChangedError();
}

export async function importLocalMindspaces({
    localRepository,
    accountRepository,
    isCurrentAccount,
    confirmImport,
    resolveConflict
}) {
    assertCurrentAccount(isCurrentAccount);
    const initial = localRepository.getSnapshot();
    const localPublic = publicMindspaces(initial);
    await localRepository.withExclusiveAccess(({ read }) => {
        if (JSON.stringify(read()) !== JSON.stringify(initial)) throw new LocalMindspacesChangedError();
    });
    if (localPublic.length === 0) return { status: "empty", imported: 0, unchanged: 0, resolved: 0 };

    if (!(await confirmImport(localPublic.length))) {
        return { status: "cancelled", imported: 0, unchanged: 0, resolved: 0 };
    }
    assertCurrentAccount(isCurrentAccount);
    await accountRepository.initialize();
    assertCurrentAccount(isCurrentAccount);

    const candidates = localPublic.map((mindspace) => ({ ...mindspace, private: false }));
    const imported = await localRepository.withExclusiveAccess(async ({ read }) => {
        if (JSON.stringify(publicMindspaces(read())) !== JSON.stringify(localPublic)) {
            throw new LocalMindspacesChangedError();
        }
        assertCurrentAccount(isCurrentAccount);
        const result = await accountRepository.importPublicMindspaces(candidates);
        assertCurrentAccount(isCurrentAccount);
        return result;
    });
    const progress = { imported: imported.imported.length, unchanged: imported.unchanged.length, resolved: 0 };

    for (const conflict of imported.conflicts) {
        assertCurrentAccount(isCurrentAccount);
        const resolution = await resolveConflict(conflict);
        if (resolution === null) return { status: "conflicts-cancelled", ...progress };
        assertCurrentAccount(isCurrentAccount);

        const expectedLocal = localPublic.find((mindspace) => mindspace.id === conflict.local.id);
        if (!expectedLocal) throw new Error("The conflicting local MindSpace was not part of the import.");
        const result = await localRepository.withExclusiveAccess(async ({ read, replaceIfUnchanged }) => {
            const before = read();
            const currentLocal = before.find((mindspace) => mindspace.id === expectedLocal.id);
            if (JSON.stringify(currentLocal) !== JSON.stringify(expectedLocal)) {
                throw new LocalMindspacesChangedError();
            }
            assertCurrentAccount(isCurrentAccount);
            const accountResult = await accountRepository.resolvePublicMindspaceConflict(conflict.account, resolution);
            assertCurrentAccount(isCurrentAccount);
            if (accountResult.status !== "resolved") return accountResult;

            const updated = before.map((mindspace) =>
                mindspace.id === expectedLocal.id ? accountResult.mindspace : mindspace);
            replaceIfUnchanged(before, updated);
            return accountResult;
        });
        if (result.status !== "resolved") return { status: result.status, ...progress };
        progress.resolved += 1;
    }

    return { status: "completed", ...progress };
}
