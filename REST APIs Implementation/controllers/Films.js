'use strict';

var utils = require('../utils/writer.js');
var Films = require('../service/FilmsService');
const constants = require('../utils/constants.js');
const { NotFoundError, BadRequestError, InternalServerError, ConflictError, ForbiddenError } = require('../components/error.js');

module.exports.getPublicFilms = (req, res, next) => {
  let numberOfFilms = 0;
  let nextPage = 0;
  let pageNo = req.query.pageNo;

  if(isNaN(pageNo) || pageNo < 1) {
    return utils.writeJson(res, new BadRequestError("Invalid page number"), 400);
  }

  Films.getPublicFilmsTotal().then(response => {
    numberOfFilms = response;
    if(numberOfFilms === 0) {
      return utils.writeJson(res, { totalPages: 1, currentPage: 1, films: [] }, 200);
    }

    Films.getPublicFilms(pageNo).then(response => {
      if(pageNo == null) pageNo = 1;
      else pageNo = Number(pageNo);
      const totalPages = Math.ceil(numberOfFilms / constants.ELEMENTS_IN_PAGE);
      nextPage = Number(pageNo) + 1;
      if(pageNo > totalPages) {
        return utils.writeJson(res, new NotFoundError("Page not found"), 404);
      } else if(pageNo === totalPages) {
        return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfFilms, films: response }, 200);
      } else {
        return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfFilms, next: `http://localhost:3001/api/films/public?pageNo=${nextPage}`, films: response }, 200);
      }
    });
  });
}

module.exports.getSinglePublicFilm = (req, res, next) => {
  const filmId = Number(req.params.filmId);

  if(isNaN(filmId) || filmId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID"), 400);
  }

  Films.getSinglePublicFilm(filmId).then(response => {
    return utils.writeJson(res, response, 200);
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PUBLIC_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else {
      return utils.writeJson(res, new InternalServerError("Internal Server Error"), 500);
    }
  });
}

module.exports.updateSinglePublicFilm = (req, res, next) => {
  const filmId = Number(req.params.filmId);

  if(isNaN(filmId) || filmId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID"), 400);
  } else if(req.body.private === true) {
    return utils.writeJson(res, new ConflictError("You cannot change the visibility of the film"), 409);
  }

  Films.updateSinglePublicFilm(req.body, filmId, req.user.id).then(response => {
    return utils.writeJson(res, null, 204);
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PUBLIC_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else if(err === 'USER_NOT_OWNER') {
      return utils.writeJson(res, new ForbiddenError("You are not the owner of this film"), 403);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  });
}

module.exports.deleteSinglePublicFilm = (req, res, next) => {
  const filmId = Number(req.params.filmId);

  if(isNaN(filmId) || filmId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID"), 400);
  }

  Films.deleteSinglePublicFilm(filmId, req.user.id).then(response => {
    return utils.writeJson(res, null, 204);
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PUBLIC_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else if(err === 'USER_NOT_OWNER') {
      return utils.writeJson(res, new ForbiddenError("You are not the owner of this film"), 403);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  });
}

module.exports.getInvitedFilms = (req, res, next) => {
  let numberOfFilms = 0;
  let nextPage = 0;
  let pageNo = req.query.pageNo;

  if(isNaN(pageNo) || pageNo < 1) {
    return utils.writeJson(res, new BadRequestError("Invalid page number"), 400);
  }

  Films.getInvitedFilmsTotal(req.user.id).then(response => {
    numberOfFilms = response;

    if(numberOfFilms === 0) {
      return utils.writeJson(res, { totalPages: 1, currentPage: 1, films: [] }, 200);
    }

    Films.getInvitedFilms(req.user.id, pageNo).then(response => {
      if(pageNo == null) pageNo = 1;
      else pageNo = Number(pageNo);
      const totalPages = Math.ceil(numberOfFilms / constants.ELEMENTS_IN_PAGE);
      nextPage = Number(pageNo) + 1;
      if(pageNo > totalPages) {
        return utils.writeJson(res, new NotFoundError("Page not found"), 404);
      } else if(pageNo === totalPages) {
        return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfFilms, films: response }, 200);
      } else {
        return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfFilms, next: `http://localhost:3001/api/films/public/invited?pageNo=${nextPage}`, films: response }, 200);
      }
    });
  });  
}

module.exports.getPrivateFilms = (req, res, next) => {
  let numberOfFilms = 0;
  let nextPage = 0;
  let pageNo = req.query.pageNo || 1;

  if(isNaN(pageNo) || pageNo < 1) {
    return utils.writeJson(res, new BadRequestError("Invalid page number"), 400);
  }

  Films.getPrivateFilmsTotal(req.user.id).then(response => {
    numberOfFilms = response;

    if(numberOfFilms === 0) {
      return utils.writeJson(res, { totalPages: 1, currentPage: 1, films: [] }, 200);
    }

    Films.getPrivateFilms(req.user.id, pageNo).then(response => {
      if(pageNo == null) pageNo = 1;
      else pageNo = Number(pageNo);
      const totalPages = Math.ceil(numberOfFilms / constants.ELEMENTS_IN_PAGE);
      nextPage = Number(pageNo) + 1;
      if(pageNo > totalPages) {
        return utils.writeJson(res, new NotFoundError("Page not found"), 404);
      } else if(pageNo === totalPages) {
        return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfFilms, films: response }, 200);
      } else {
        return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfFilms, next: `http://localhost:3001/api/films/private?pageNo=${nextPage}`, films: response }, 200);
      }
    });
  });
}

module.exports.getSinglePrivateFilm = (req, res, next) => {
  const filmId = Number(req.params.filmId);

  if(isNaN(filmId) || filmId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID"), 400);
  }

  Films.getSinglePrivateFilm(filmId, req.user.id).then(response => {
    return utils.writeJson(res, response, 200);
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PRIVATE_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else if(err === 'USER_NOT_OWNER') {
      return utils.writeJson(res, new ForbiddenError("You are not the owner of this film"), 403);
    } else {
      return utils.writeJson(res, new InternalServerError("Internal Server Error"), 500);
    }
  });
}

module.exports.updateSinglePrivateFilm = (req, res, next) => {
  const filmId = Number(req.params.filmId);

  if(isNaN(filmId) || filmId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID"), 400);
  } else if(req.body.private === false) {
    return utils.writeJson(res, new ConflictError("You cannot change the visibility of the film"), 409);
  }

  Films.updateSinglePrivateFilm(req.body, filmId, req.user.id).then(response => {
    return utils.writeJson(res, null, 204);
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PRIVATE_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else if(err === 'USER_NOT_OWNER') {
      return utils.writeJson(res, new ForbiddenError("You are not the owner of this film"), 403);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  });
}

module.exports.deleteSinglePrivateFilm = (req, res, next) => {
  const filmId = Number(req.params.filmId);

  if(isNaN(filmId) || filmId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID"), 400);
  }

  Films.deleteSinglePrivateFilm(filmId, req.user.id).then(response => {
    return utils.writeJson(res, null, 204);
  }).catch(err => {
    if(err === 'NO_FILMS') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else if(err === 'USER_NOT_OWNER') {
      return utils.writeJson(res, new ForbiddenError("You are not the owner of this film"), 403);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  });
}

module.exports.createFilm = (req, res, next) => {
  Films.createFilm(req.body, req.user.id).then(response => {
    return utils.writeJson(res, response, 201);
  }).catch(err => {
    return utils.writeJson(res, new InternalServerError(), 500);
  });
}