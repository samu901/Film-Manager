'use strict';

var utils = require('../utils/writer.js');
var Users = require('../service/UsersService');
const { InternalServerError, UnauthorizedError, BadRequestError, NotFoundError } = require('../components/error.js');

module.exports.authenticateUser = function authenticateUser (req, res, next) {
  Users.authenticateUser(req, res, next)
    .then(function (response) {
      return utils.writeJson(res, response);
    })
    .catch(function (response) {
      if(response === 'NO_USER'){
        return utils.writeJson(res, new UnauthorizedError('Invalid username and/or password'), 401);
      } else {
        return utils.writeJson(res, new InternalServerError(), 500);
      }
    });
};

module.exports.getSingleUser = function getSingleUser (req, res, next) {
  const userId = Number(req.params.userId);

  if(isNaN(userId) || userId < 0){
    return utils.writeJson(res, new BadRequestError('Invalid user ID'), 400);
  }

  Users.getUserById(userId)
    .then(function (response) {
      if(!response) return utils.writeJson(res, new NotFoundError('User not found'), 404);
      else return utils.writeJson(res, response, 200);
    })
    .catch(function (response) {
      return utils.writeJson(res, new InternalServerError(), 500);
    });
};

module.exports.getUsers = function getUsers (req, res, next) {
  Users.getUsers()
    .then(function (response) {
      return utils.writeJson(res, response, 200);
    })
    .catch(function (response) {
      return utils.writeJson(res, new InternalServerError(), 500);
    });
};

module.exports.logoutUser = function logoutUser (req, res, next) {
  Users.logoutUser(res, req)
    .then(function (response) {
      return utils.writeJson(res, null, 204);
    })
    .catch(function (response) {
      if(response === 'NO_USER'){
        return utils.writeJson(res, new UnauthorizedError('No user is currently logged in'), 401);
      } else {
        return utils.writeJson(res, new InternalServerError(), 500);
      }
    });
};
