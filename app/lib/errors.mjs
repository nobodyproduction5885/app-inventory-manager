export class InventoryError extends Error {
    constructor(code, message, exitCode = 2, details = undefined) {
        super(message);
        this.name = 'InventoryError';
        this.code = code;
        this.exitCode = exitCode;
        this.details = details;
    }
}
export function requireThat(condition, code, message, exitCode = 2, details) {
    if (!condition)
        throw new InventoryError(code, message, exitCode, details);
}
export function safeError(error) {
    if (error instanceof InventoryError)
        return { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) };
    if (error?.code === 'SQLITE_BUSY' || String(error?.message).includes('database is locked'))
        return { code: 'BUSY', message: 'The database is busy. Retry with the same request ID.' };
    return { code: 'INTERNAL', message: 'The operation failed. No success is claimed; inspect integrity before retrying.' };
}
