module.exports.AppError = class AppError {
    constructor(code, name, message) {
        this.code = code;
        this.name = name;
        this.message = message;
    }
}

module.exports.BadRequestError = class BadRequestError extends this.AppError {
    constructor(message = "The request could not be understood or was missing required parameters") {
        super(400, "Bad Request", message);
    }
}

module.exports.UnauthorizedError = class UnauthorizedError extends this.AppError {
    constructor(message = "You are not authenticated") {
        super(401, "Unauthorized", message);
    }
}

module.exports.ForbiddenError = class ForbiddenError extends this.AppError {
    constructor(message = "You do not have permission to access this resource") {
        super(403, "Forbidden", message);
    }
}

module.exports.NotFoundError = class NotFoundError extends this.AppError {
    constructor(message = "The requested resource was not found") {
        super(404, "Not Found", message);
    }
}

module.exports.ConflictError = class ConflictError extends this.AppError {
    constructor(message = "The request could not be completed due to a conflict with the current state of the resource") {
        super(409, "Conflict", message);
    }
}

module.exports.InternalServerError = class InternalServerError extends this.AppError {
    constructor(message = "An unexpected error occurred") {
        super(500, "Internal Server Error", message);
    }
}