'use strict';
const serviceUtils = require('../utils/serviceUtils.js');
const db = require('../components/db');
const Review = require('../components/review');
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);

/**
 * Retrieve the list of all the reviews that have been issued/completed for a public film
 * All the reviews that have been issued/completed for the public film with ID filmId are retrieved. A pagination mechanism is used to limit the size of messages. This operation does not require authentication. 
 *
 * filmId Long ID of the film whose reviews must be retrieved
 * pageNo Integer ID of the requested page (if absent, the first page is returned)' (optional)
 * returns Reviews
 **/
exports.getFilmReviews = function (pageNo, filmId, retrieveStatus, status) {
  return new Promise((resolve, reject) => {
    let sql = "";
    let extra = "";
    switch(status) {
        case 'pending':
          extra += " AND status = 'pending' AND acceptExpiration >= strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now')";
          break;
        case 'accepted':
          extra += " AND status = 'accepted'";
          break;
        case 'canceled':
          extra += " AND (status = 'canceled' OR (status = 'pending' AND acceptExpiration < strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now')))";
    }

    if(retrieveStatus) {
      sql = `SELECT r.filmId as fid, r.reviewerId as rid, completed, status, acceptExpiration, reviewDate, rating, review, c.total_rows FROM reviews r, (SELECT count(*) total_rows FROM reviews l WHERE l.filmId = ? ${extra} ) c WHERE  r.filmId = ? ${extra}`;
    } else {
      sql = "SELECT r.filmId as fid, r.reviewerId as rid, completed, reviewDate, rating, review, c.total_rows FROM reviews r, (SELECT count(*) total_rows FROM reviews l WHERE l.filmId = ? AND (status = 'accepted' OR (status = 'pending' AND acceptExpiration >= strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now') ))) c WHERE  r.filmId = ? AND (status = 'accepted' OR (status = 'pending' AND acceptExpiration >= strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now') ))";
    }
    var params = serviceUtils.getReviewPagination(pageNo, filmId);
    if (params.length != 2) sql = sql + " LIMIT ?,?";
    console.log(sql, params);
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        let reviews = rows.map((row) => serviceUtils.createReview(row));
        resolve(reviews);
      }
    });
  });
}

/**
* Retrieve the number of reviews of the film with ID filmId
* 
* Input: 
* - filmId: the ID of the film whose reviews need to be retrieved
* Output:
* - total number of reviews of the film with ID filmId
* 
**/
exports.getFilmReviewsTotal = function (filmId, status) {
  return new Promise((resolve, reject) => {
    var sqlNumOfReviews = "SELECT count(*) total FROM reviews WHERE filmId = ?";
    const params = [filmId];
    if(status !== undefined) {
      if(status === 'canceled') {
        sqlNumOfReviews += " AND (status = ? OR (status = 'pending' AND acceptExpiration < strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now')))";
      } else if(status === 'pending') {
        sqlNumOfReviews += " AND status = ? AND acceptExpiration >= strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now')";
      } else {
        sqlNumOfReviews += " AND status = ?";
      }
      params.push(status);
    } 

    console.log(sqlNumOfReviews, params);

    db.get(sqlNumOfReviews, params, (err, size) => {
      if (err) {
        reject(err);
      } else {
        resolve(size.total);
      }
    });
  });
}


/**
 * Issue film review to some users
 * The film with ID filmId is assigned to one or more users for review and the corresponding reviews are created. The users are specified in the review representations in the request body. This operation can only be performed by the owner.
 *
 * body List the new film reviews, including the users to whom they are issued
 * filmId Long ID of the film
 * returns List
 **/
exports.issueFilmReview = function (invitations, owner) {
  return new Promise((resolve, reject) => {
    const sql1 = "SELECT owner, private FROM films WHERE id = ?";
    db.all(sql1, [invitations[0].filmId], (err, rows) => {
      console.log(rows);
      if (err) {
        reject(err);
      }
      else if (rows.length === 0) {
        reject("NO_FILMS");
      }
      else if (owner != rows[0].owner) {
        reject("USER_NOT_OWNER");
      } else if (rows[0].private == 1) {
        reject("PRIVATE_FILM");
      }
      else {
        var sql2 = 'SELECT * FROM users';
        var invitedUsers = [];
        for (var i = 0; i < invitations.length; i++) {
          if (i == 0) sql2 += ' WHERE id = ?';
          else sql2 += ' OR id = ?'
          invitedUsers[i] = invitations[i].reviewerId;
        }
        db.all(sql2, invitedUsers, async function (err, rows) {
          if (err) {
            reject(err);
          }
          else if (rows.length !== invitations.length){
            reject("REVIEWER_ID_IS_NOT_USER");
          }
          else {
            const sql3 = 'INSERT INTO reviews(filmId, reviewerId, completed, status, acceptExpiration) VALUES(?,?,0, "pending", ?)';
            var finalResult = [];
            for (var i = 0; i < invitations.length; i++) {
              var singleResult;
              try {
                singleResult = await issueSingleReview(sql3, invitations[i].filmId, invitations[i].reviewerId, dayjs(invitations[i].acceptExpiration).toISOString());
                finalResult[i] = singleResult;
              } catch (error) {
                if (error === "EXISTING_REVIEW") {
                  reject("EXISTING_REVIEW");
                  return;
                }
                reject('Error in the creation of the review data structure');
                break;
              }
            }

            if (finalResult.length !== 0) {
              resolve(finalResult);
            }
          }
        });
      }
    });
  });
}

const issueSingleReview = function (sql3, filmId, reviewerId, acceptExpiration) {
  return new Promise((resolve, reject) => {
    db.run(sql3, [filmId, reviewerId, acceptExpiration], function (err) {
      if (err) {
        if (err.code === "SQLITE_CONSTRAINT" && err.message.includes("UNIQUE constraint failed")) {

          reject("EXISTING_REVIEW");
        } else {
          reject(err);
        }
      } else {
        var createdReview = new Review(filmId, reviewerId, false, 'pending', acceptExpiration);
        resolve(createdReview);
      }
    });
  })
}


/**
 * Delete a review invitation
 * The review of the film with ID filmId and issued to the user with ID reviewerId is deleted. This operation can only be performed by the owner, and only if the review has not yet been completed by the reviewer.
 *
 * filmId Long ID of the film whose review invitation must be deleted
 * reviewerId Long ID of the user to whom the review has been issued
 * no response value expected for this operation
 **/
exports.deleteSingleReview = function (filmId, reviewerId, owner) {
  return new Promise((resolve, reject) => {
    const sql1 = "SELECT f.owner, r.completed FROM films f, reviews r WHERE f.id = r.filmId AND f.id = ? AND r.reviewerId = ?";
    db.all(sql1, [filmId, reviewerId], (err, rows) => {
      if (err)
        reject(err);
      else if (rows.length === 0)
        reject("NO_REVIEWS");
      else if (owner != rows[0].owner) {
        reject("USER_NOT_OWNER");
      }
      else if (rows[0].completed == 1) {
        reject("ALREADY_COMPLETED");
      }
      else {
        const sql2 = 'DELETE FROM reviews WHERE filmId = ? AND reviewerId = ?';
        db.run(sql2, [filmId, reviewerId], (err) => {
          if (err)
            reject(err);
          else
            resolve(null);
        })
      }
    });
  });

}


/**
 * Retrieve a review that has been issued/completed for a film
 * The review of the film with ID filmID issued to the user with ID reviewerId is retrieved. This operation does not require authentication. 
 *
 * filmId Long ID of the film whose reviews must be retrieved
 * reviewerId Long ID of the user to whom the review has been issued
 * returns Review
 **/
exports.getSingleReview = function (filmId, reviewerId) {
  return new Promise((resolve, reject) => {
    const sql = "SELECT filmId as fid, reviewerId as rid, completed, status, acceptExpiration, reviewDate, rating, review FROM reviews WHERE filmId = ? AND reviewerId = ?";
    db.all(sql, [filmId, reviewerId], (err, rows) => {
      if (err)
        reject(err);
      else if (rows.length === 0)
        reject("NO_REVIEWS");
      /*else if((rows[0].status === 'pending' && dayjs().isAfter(dayjs(rows[0].acceptExpiration))) || rows[0].status === 'canceled')
        reject("REVIEW_EXPIRED");*/
      else {
        
        var review = serviceUtils.createReview(rows[0]);
        resolve(review);
      }
    });
  });
}



/**
 * Complete a review
 * The review of the film with ID filmId and issued to the user with ID reviewerId is completed. This operation only allows setting the \"completed\" property to the \"true\" value, and changing the values of the \"reviewDate\", \"rating\", and \"review\" properties. This operation can be performed only by the invited reviewer.
 *
 * body Review The updated Review object (optional)
 * filmId Long ID of the film whose review must be completed
 * reviewerId Long ID of the user to whom the review has been issued
 * no response value expected for this operation
 **/
exports.updateSingleReview = function (review, filmId, reviewerId) {
  return new Promise((resolve, reject) => {

    const sql1 = "SELECT * FROM reviews WHERE filmId = ? AND reviewerId = ?";
    db.all(sql1, [filmId, reviewerId], (err, rows) => {
      if (err)
        reject(err);
      else if (rows.length === 0 || rows[0].status === 'canceled' || (rows[0].status === 'pending' && dayjs().isAfter(dayjs(rows[0].acceptExpiration))))
        reject("NO_REVIEWS");
      else if (reviewerId != rows[0].reviewerId)
        reject("USER_NOT_REVIEWER");
      else if (rows[0].status === 'pending')
        reject("REVIEW_NOT_ACCEPTED");
      else {
        var sql2 = 'UPDATE reviews SET completed = ?';
        var parameters = [review.completed];
        if (review.reviewDate != undefined) {
          sql2 = sql2.concat(', reviewDate = ?');
          parameters.push(review.reviewDate);
        }
        if (review.rating != undefined) {
          sql2 = sql2.concat(', rating = ?');
          parameters.push(review.rating);
        }
        if (review.review != undefined) {
          sql2 = sql2.concat(', review = ?');
          parameters.push(review.review);
        }
        sql2 = sql2.concat(' WHERE filmId = ? AND reviewerId = ?');
        parameters.push(filmId);
        parameters.push(reviewerId);

        db.run(sql2, parameters, function (err) {
          if (err) {
            reject(err);
          } else {
            resolve(null);
          }
        })
      }
    });
  });
}

exports.assignReviewBalanced = () => {
  return new Promise((resolve, reject) => {
    const sql1 = 'SELECT id, owner FROM films WHERE id NOT IN (SELECT DISTINCT filmId FROM reviews) AND private = 0';
    db.all(sql1, [], (err, filmsWithNoReview) => {
      if(err) 
        reject(err);
      else if(filmsWithNoReview.length === 0) {
        resolve([]);
      } else {
        const sql2 = 'SELECT id, COUNT(*) OVER () as totalUsers FROM users';
        db.all(sql2, [], (err, users) => {
          if(err) 
            reject(err);
          else {
            if(users.length === 0)
              resolve([]);
            else {
              const reviewPerUser = Math.floor(filmsWithNoReview.length / users.length);
              const extraReviews = filmsWithNoReview.length % users.length;
              const reviewsToAssign = new Map();
              for(let i=0; i<users.length; i++) {
                for(let j=0; j<reviewPerUser; j++) {
                  const filmId = filmsWithNoReview[i * reviewPerUser + j].id;
                  const review = {
                    filmId,
                    reviewerId: users[i].id,
                    completed: false,
                    status: 'pending',
                    acceptExpiration: dayjs().add(7, 'day').millisecond(0).toISOString()
                  };
                  if(!reviewsToAssign.has(filmId)) reviewsToAssign.set(filmId, [review]);
                  else reviewsToAssign.get(filmId).push(review);
                }
              }
              for(let k=0; k<extraReviews; k++) {
                const filmId = filmsWithNoReview[reviewPerUser * users.length + k].id;
                const review = {
                  filmId,
                  reviewerId: users[k].id,
                  completed: false,
                  status: 'pending',
                  acceptExpiration: dayjs().add(7, 'day').millisecond(0).toISOString()
                };
                if(!reviewsToAssign.has(filmId)) reviewsToAssign.set(filmId, [review]);
                else reviewsToAssign.get(filmId).push(review);
              }

              for(const [filmId, reviews] of reviewsToAssign.entries()) {
                reviews.forEach(review => {
                  issueSingleReview('INSERT INTO reviews(filmId, reviewerId, completed, status, acceptExpiration) VALUES(?,?,0,"pending",?)', filmId, review.reviewerId, review.acceptExpiration).catch(err => {
                    reject(err);
                  });
                })
              }

              resolve(Array.from(reviewsToAssign.values()).flat());
            }
          }
        });
      }
    });
  });
}

exports.acceptSingleReview = function(filmId, reviewerId) {
  return new Promise((resolve, reject) => {
    const sql1 = "SELECT * FROM reviews WHERE filmId = ? AND reviewerId = ?";
    db.get(sql1, [filmId, reviewerId], (err, row) => {
      if(err)
        reject(err);
      else if(!row)
        reject("NO_REVIEW");
      else if(row.status === 'accepted')
        reject("REVIEW_ALREADY_ACCEPTED");
      else if (row.status === 'canceled' || dayjs().isAfter(dayjs(row.acceptExpiration)))
        reject("ACCEPT_EXPIRED");
      else {
        const sql2 = "UPDATE reviews SET status = 'accepted' WHERE filmId = ? AND reviewerId = ?";
        db.run(sql2, [filmId, reviewerId], function(err) {
          if(err)
            reject(err);
          else
            resolve(null);
        });
      }
    });
  });
}

exports.getUserInvitationsTotal = function(userId) {
  return new Promise((resolve, reject) => {
    let sql = "SELECT count(*) as total from reviews WHERE reviewerId = ? AND status = 'pending' AND acceptExpiration >= strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now')";

    db.get(sql, [userId], (err, size) => {
      if (err) {
        reject(err);
      } else {
        resolve(size.total);
      }
    });
  });
}

exports.getUserInvitations = function (pageNo, userId) {
  return new Promise((resolve, reject) => {
    let sql = `SELECT r.filmId as fid, r.reviewerId as rid, completed, status, acceptExpiration, reviewDate, rating, review, c.total_rows FROM reviews r, (SELECT count(*) total_rows FROM reviews l WHERE l.reviewerId = ? AND status = 'pending' AND acceptExpiration >= strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now')) c WHERE  r.reviewerId = ? AND status = 'pending' AND acceptExpiration >= strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now')`;
    console.log(sql);
    var params = serviceUtils.getReviewPagination(pageNo, userId);
    if (params.length != 2) sql = sql + " LIMIT ?,?";
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        let reviews = rows.map((row) => serviceUtils.createReview(row));
        resolve(reviews);
      }
    });
  });
}

exports.acceptAllPendingReviews = function(userId) {
  return new Promise((resolve, reject) => {
    const sql = "UPDATE reviews SET status = 'accepted' WHERE reviewerId = ? AND status = 'pending' AND acceptExpiration >= strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now')";
    db.run(sql, [userId], function(err) {
      if(err)
        reject(err);
      else {
        console.log(`Accepted ${this.changes} reviews for user ${userId}`);
        resolve(null);
      }
    });
  });
}

exports.cancelExpiredReviews = function() {
  return new Promise((resolve, reject) => {
    const sql = "UPDATE reviews SET status = 'canceled' WHERE status = 'pending' AND acceptExpiration < strftime('%Y-%m-%dT%H:%M:%S.000Z', 'now')";
    db.run(sql, [], function(err) {
      if(err)
        reject(err);
      else {
        resolve(this.changes);
      }
    });
  });
}