'use strict';

var utils = require('../utils/writer.js');
var Reviews = require('../service/ReviewsService');
const Films = require('../service/FilmsService');
const constants = require('../utils/constants.js');
const { BadRequestError, NotFoundError, InternalServerError, ConflictError, ForbiddenError } = require('../components/error.js');
const dayjs = require('dayjs');
const isSameOrAfter = require('dayjs/plugin/isSameOrAfter');
dayjs.extend(isSameOrAfter);

module.exports.assignReviewBalanced = function assignReviewBalanced (req, res, next) {
  Reviews.assignReviewBalanced().then(response => {
    return utils.writeJson(res, response, 201);
  }).catch(err => {
    console.log(err);
    return utils.writeJson(res, new InternalServerError(), 500);
  })
}; //fatto

module.exports.deleteSingleReview = function deleteSingleReview (req, res, next) {
  const filmId = Number(req.params.filmId);
  const reviewerId = Number(req.params.reviewerId);

  if(isNaN(filmId) || filmId < 0 || isNaN(reviewerId) || reviewerId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID and/or reviewer ID"), 400);
  }

  Films.getSinglePublicFilm(filmId).then(film => {
    Reviews.deleteSingleReview(filmId, reviewerId, req.user.id).then(response => {
      return utils.writeJson(res, null, 204);
    }).catch(err => {
      if(err === 'NO_REVIEWS') {
        return utils.writeJson(res, new NotFoundError("Review not found"), 404);
      } else if(err === 'USER_NOT_OWNER') {
        return utils.writeJson(res, new ForbiddenError('You are not the owner of that film'), 403);
      } else if(err === 'ALREADY_COMPLETED') {
        return utils.writeJson(res, new ConflictError('The review has already been completed'), 409);
      } else {
        return utils.writeJson(res, new InternalServerError(), 500);
      }
    });
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PUBLIC_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  });
  
}; //fatto

module.exports.getFilmReviews = function getFilmReviews (req, res, next) {
  let numberOfReviews = 0;
  let nextPage = 0;
  let pageNo = req.query.pageNo;
  const filmId = Number(req.params.filmId);
  const status = req.query.status ? req.query.status.toLowerCase().trim() : undefined;
  if(isNaN(filmId) || filmId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID"), 400);
  } else if(!['pending', 'accepted', 'canceled', undefined].includes(status)) {
    return utils.writeJson(res, new BadRequestError("Invalid status filter"), 400);
  }

  Films.getSinglePublicFilm(filmId).then(film => {
    const isOwner = req.user && req.user.id === film.owner;

    if(!isOwner) {
      return utils.writeJson(res, new ForbiddenError("You are not the owner of that film"), 403);
    }

    Reviews.getFilmReviewsTotal(filmId, status).then(response => {
      numberOfReviews = response;
      console.log("Total reviews: " + numberOfReviews);
      if(numberOfReviews === 0) {
        return utils.writeJson(res, { totalPages: 1, currentPage: 1, reviews: [] }, 200);
      }

      Reviews.getFilmReviews(pageNo, filmId, isOwner, status).then(response => {
        if(pageNo == null) pageNo = 1;
        else pageNo = Number(pageNo);
        const totalPages = Math.ceil(numberOfReviews / constants.ELEMENTS_IN_PAGE);
        nextPage = Number(pageNo) + 1;
        if(isNaN(pageNo) || pageNo < 1) {
          return utils.writeJson(res, new BadRequestError("Invalid page number"), 400);
        } else if(pageNo > totalPages) {
          return utils.writeJson(res, new NotFoundError("Page not found"), 404);
        } else if(pageNo === totalPages) {
          return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfReviews, reviews: response }, 200);
        } else {
          console.log(pageNo === totalPages);
          return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfReviews, next: `http://localhost:3001/api/films/public/${filmId}/reviews?pageNo=${nextPage}`, reviews: response }, 200);
        }
      });

    }).catch(err => {
      return utils.writeJson(res, new InternalServerError(), 500);
    });
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PUBLIC_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  });
}; //fatto

module.exports.getSingleReview = function getSingleReview (req, res, next) {
  const filmId = Number(req.params.filmId);
  const reviewerId = Number(req.params.reviewerId);

  if(isNaN(filmId) || filmId < 0 || isNaN(reviewerId) || reviewerId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID and/or reviewer ID"), 400);
  }

  Films.getSinglePublicFilm(filmId).then(film => {
    Reviews.getSingleReview(filmId, reviewerId).then(review => {
      console.log(dayjs(review.acceptExpiration));
      if(!req.user || req.user.id !== film.owner) {
        if(review.status === 'canceled' || (review.status === 'pending' && dayjs().isAfter(dayjs(review.acceptExpiration)))) return utils.writeJson(res, new NotFoundError("Review not found"), 404);
        delete review.status;
        delete review.acceptExpiration;
      }
      return utils.writeJson(res, review, 200);
    }).catch(error => {
      if(error === 'NO_REVIEWS' || error === 'REVIEW_EXPIRED') {
        return utils.writeJson(res, new NotFoundError("Review not found"), 404);
      } else {
        return utils.writeJson(res, new InternalServerError(), 500);
      }
    });
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PUBLIC_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  })

}; //fatto

module.exports.issueFilmReview = function issueFilmReview (req, res, next) {
  const filmId = Number(req.params.filmId);

  if(isNaN(filmId) || filmId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID"), 400);
  } else if(req.body.some(review => review.status !== 'pending')) {
    return utils.writeJson(res, new BadRequestError("All reviews must be marked as pending"), 400);
  } else if(req.body.some(r => !dayjs(r.acceptExpiration).isAfter(dayjs()))) {
    return utils.writeJson(res, new BadRequestError("The accept expiration date must be in the future"), 400);
  } else if(req.body.some(r => r.filmId !== filmId)) {
    return utils.writeJson(res, new BadRequestError("Film ID in the body do not match the one in the path"), 400);
  }

  Films.getSinglePublicFilm(filmId).then(film => {
    Reviews.issueFilmReview(req.body, req.user.id).then(response => {
      return utils.writeJson(res, response, 201);
    }).catch(error => {
      if(error === 'NO_FILMS' || error === 'PRIVATE_FILM') {
        return utils.writeJson(res, new NotFoundError("Film not found"), 404);
      } else if(error === 'REVIEWER_ID_IS_NOT_USER') {
        return utils.writeJson(res, new NotFoundError('One of the user IDs is not valid'), 404);
      } else if(error === 'EXISTING_REVIEW') {
        return utils.writeJson(res, new ConflictError('One review for that reviewer on that film already exists'), 409);
      } else if(error === 'USER_NOT_OWNER') {
        return utils.writeJson(res, new ForbiddenError('You are not the owner of that film'), 403);
      } else {
        console.log(error);
        return utils.writeJson(res, new InternalServerError(), 500);
      }
    });
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PUBLIC_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  })
}; //fatto

module.exports.updateSingleReview = function updateSingleReview (req, res, next) {
  const filmId = Number(req.params.filmId);
  const reviewerId = Number(req.params.reviewerId);

  if(isNaN(filmId) || filmId < 0 || isNaN(reviewerId) || reviewerId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID and/or reviewer ID"), 400);
  } else if(!req.body.completed) {
    return utils.writeJson(res, new BadRequestError("The review must be marked as completed"), 409);
  } else if(req.user.id !== reviewerId) {
    return utils.writeJson(res, new ForbiddenError("You are not the reviewer of that review"), 409);
  } else if(req.body.reviewerId !== reviewerId || req.body.filmId !== filmId) {
    return utils.writeJson(res, new BadRequestError("Film ID and/or reviewer ID in the body do not match the ones in the path"), 400);
  } else if(req.body.pending) {
    return utils.writeJson(res, new BadRequestError("The review must be marked as accepeted"), 400);
  }

  Films.getSinglePublicFilm(filmId).then(film => {
    Reviews.updateSingleReview(req.body, filmId, reviewerId).then(response => {
      return utils.writeJson(res, response, 204);
    }).catch(err => {
      if(err === 'NO_REVIEWS') {
        return utils.writeJson(res, new NotFoundError("Review not found"), 404);
      } else if(err === 'USER_NOT_REVIEWER') {
        return utils.writeJson(res, new ForbiddenError('You are not the reviewer of that review'), 403);
      } else if(err === 'REVIEW_NOT_ACCEPTED') {
        return utils.writeJson(res, new ConflictError('The review has not been accepted'), 409);
      } else {
        return utils.writeJson(res, new InternalServerError(), 500);
      }
    });
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PUBLIC_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  })
}; //fatto

module.exports.acceptSingleReview = (req, res, next) => {
  const filmId = Number(req.params.filmId);
  const reviewerId = Number(req.params.reviewerId);

  if(isNaN(filmId) || filmId < 0 || isNaN(reviewerId) || reviewerId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid film ID and/or reviewer ID"), 400);
  } else if(req.body.status !== 'accepted') {
    return utils.writeJson(res, new BadRequestError("The review must be marked as accepted"), 400);
  } else if(req.user.id !== reviewerId) {
    return utils.writeJson(res, new ForbiddenError("You are not the reviewer of that review"), 403);
  }

  Films.getSinglePublicFilm(filmId).then(film => {
    Reviews.acceptSingleReview(filmId, reviewerId).then(response => {
      return utils.writeJson(res, response, 204);
    }).catch(err => {
      if(err === 'NO_REVIEW')
        return utils.writeJson(res, new NotFoundError("Review not found"), 404);
      else if(err === 'REVIEW_ALREADY_ACCEPTED')
        return utils.writeJson(res, new ConflictError('The review has already been accepted'), 409);
      else if(err === 'ACCEPT_EXPIRED')
        return utils.writeJson(res, new NotFoundError('Review invitation not found'), 404);
      else 
        return utils.writeJson(res, new InternalServerError(), 500);
    });
  }).catch(err => {
    if(err === 'NO_FILMS' || err === 'NO_PUBLIC_FILM') {
      return utils.writeJson(res, new NotFoundError("Film not found"), 404);
    } else {
      return utils.writeJson(res, new InternalServerError(), 500);
    }
  })
} //fatto

module.exports.acceptReviews = (req, res, next) => {
  const userId = Number(req.params.userId);

  if(isNaN(userId) || userId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid user ID"), 400);
  } else if(req.user.id !== userId) {
    return utils.writeJson(res, new ForbiddenError("You are not that user"), 403);
  }

  Reviews.acceptAllPendingReviews(userId).then(response => {
    return utils.writeJson(res, null, 204);
  }).catch(err => {
    console.log(err);
    return utils.writeJson(res, new InternalServerError(), 500);
  });
} //fatto

module.exports.getInvitations = (req, res, next) => {
  const userId = Number(req.params.userId);
  let pageNo = req.query.pageNo;

  if(isNaN(userId) || userId < 0) {
    return utils.writeJson(res, new BadRequestError("Invalid user ID"), 400);
  } else if(req.user.id !== userId) {
    return utils.writeJson(res, new ForbiddenError("You are not that user"), 403);
  }

  let numberOfReviews = 0;
  let nextPage = 0;

  Reviews.getUserInvitationsTotal(req.user.id).then(response => {
    numberOfReviews = response;
    if(numberOfReviews === 0) {
      return utils.writeJson(res, { totalPages: 1, currentPage: 1, reviews: [] }, 200);
    }

    Reviews.getUserInvitations(pageNo, req.user.id).then(response => {
      if(pageNo == null) pageNo = 1;
      else pageNo = Number(pageNo);
      const totalPages = Math.ceil(numberOfReviews / constants.ELEMENTS_IN_PAGE);
      nextPage = Number(pageNo) + 1;
      if(isNaN(pageNo) || pageNo < 1) {
        return utils.writeJson(res, new BadRequestError("Invalid page number"), 400);
      } else if(pageNo > totalPages) {
        return utils.writeJson(res, new NotFoundError("Page not found"), 404);
      } else if(pageNo === totalPages) {
        return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfReviews, reviews: response }, 200);
      } else {
        console.log(pageNo === totalPages);
        return utils.writeJson(res, { totalPages: totalPages, currentPage: Number(pageNo), totalItems: numberOfReviews, next: `http://localhost:3001/api/users/${userId}/invitations?pageNo=${nextPage}`, reviews: response }, 200);
      }
    }).catch(err => {
      console.log(err);
      return utils.writeJson(res, new InternalServerError(), 500);
    })
  }).catch(err => {
    console.log(err);
    return utils.writeJson(res, new InternalServerError(), 500);
  });
} //fatto

setInterval(() => {
  Reviews.cancelExpiredReviews().then((expired) => {
    console.log(`Canceled ${expired} expired reviews`);
  }).catch(err => {
    console.log("Error during expired pending reviews cleanup: " + err);
  });
}, 1 * 60 * 1000);