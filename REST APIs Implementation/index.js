'use strict';

var path = require('path');
var http = require('http');
var cors = require('cors');
var fs = require('fs');
var oas3Tools = require('oas3-tools');
var { Validator, ValidationError } = require('express-json-validator-middleware');
const addFormats = require('ajv-formats').default;
var serverPort = 3001;
var passport = require('passport');
require('./passport-config');
var session = require('express-session');
const { BadRequestError } = require('./components/error');

// controllers import
const apiController = require('./controllers/Api');
const filmController = require('./controllers/Films');
const reviewController = require('./controllers/Reviews');
const userController = require('./controllers/Users');
const { UnauthorizedError } = require('./components/error');

// Swagger configuration
const options = {
    routing: {
        controllers: path.join(__dirname, './controllers')
    },
};
var expressAppConfig = oas3Tools.expressAppConfig(path.join(__dirname, '../REST APIs Design/openapi.json'), options);
var app = expressAppConfig.getApp();


// Creating the session
app.use(cors({
    origin: 'http://localhost:3000',
    credentials: true,
}));
app.use(session({
    secret: "shhhhh... it's a secret!",
    resave: false,
    saveUninitialized: false,
}));
app.use(passport.authenticate('session'));


// Defining authentication verification middleware 
const isLoggedIn = (req, res, next) => {
    if (req.isAuthenticated()) {
        return next();
    }
    return res.status(401).json(new UnauthorizedError('You are not authenticated'));
}

/*** JSON Validator Setup ***/
const filmSchema = JSON.parse(fs.readFileSync(path.join(__dirname, './schemas/film_schema.json')).toString());
const reviewSchema = JSON.parse(fs.readFileSync(path.join(__dirname, './schemas/review_schema.json')).toString());
const reviewsSchema = JSON.parse(fs.readFileSync(path.join(__dirname, './schemas/reviews_schema.json')).toString());
const userSchema = JSON.parse(fs.readFileSync(path.join(__dirname, './schemas/user_schema.json')).toString());
const validator = new Validator({ allErrors: true });
validator.ajv.addSchema([filmSchema, reviewSchema, reviewsSchema, userSchema]);
addFormats(validator.ajv);
const validate = validator.validate;

/*** Route Definitions ***/
app.get('/api', apiController.getFilmManager);
app.get('/api/films/public', filmController.getPublicFilms);
app.get('/api/films/public/invited', isLoggedIn, filmController.getInvitedFilms);
app.post('/api/films/public/assignments', isLoggedIn, reviewController.assignReviewBalanced);
app.get('/api/films/public/:filmId', filmController.getSinglePublicFilm);
app.put('/api/films/public/:filmId', isLoggedIn, validate({ body: filmSchema }), filmController.updateSinglePublicFilm);
app.delete('/api/films/public/:filmId', isLoggedIn, filmController.deleteSinglePublicFilm);
app.get('/api/films/private', isLoggedIn, filmController.getPrivateFilms);
app.get('/api/films/private/:filmId', isLoggedIn, filmController.getSinglePrivateFilm);
app.put('/api/films/private/:filmId', isLoggedIn, validate({ body: filmSchema }), filmController.updateSinglePrivateFilm);
app.delete('/api/films/private/:filmId', isLoggedIn, filmController.deleteSinglePrivateFilm);
app.post('/api/films', isLoggedIn, validate({ body: filmSchema }), filmController.createFilm);
app.get('/api/films/public/:filmId/reviews', isLoggedIn, reviewController.getFilmReviews);
app.get('/api/films/public/:filmId/reviews/:reviewerId', reviewController.getSingleReview);
app.post('/api/films/public/:filmId/reviews', isLoggedIn, validate({ body: reviewsSchema }), reviewController.issueFilmReview);
app.delete('/api/films/public/:filmId/reviews/:reviewerId', isLoggedIn, reviewController.deleteSingleReview);
app.put('/api/films/public/:filmId/reviews/:reviewerId', isLoggedIn, validate({ body: reviewSchema }), reviewController.updateSingleReview);
app.patch('/api/films/public/:filmId/reviews/:reviewerId', isLoggedIn, validate({ body: { type: "object", "properties": { "status": { "type": "string", "enum": ["pending", "accepted", "canceled"] } }, "required": ["status"] } }), reviewController.acceptSingleReview);
app.get('/api/users/:userId/invitations/pending', isLoggedIn, reviewController.getInvitations);
app.patch('/api/users/:userId/invitations/pending', isLoggedIn, reviewController.acceptReviews);
// User Routes
app.get('/api/users', isLoggedIn, userController.getUsers);
app.get('/api/users/:userId', isLoggedIn, userController.getSingleUser);
app.post('/api/users/authenticator', userController.authenticateUser);
app.delete('/api/users/authenticator/current', isLoggedIn, userController.logoutUser);

/*** Error Handling Middleware ***/
app.use((err, req, res, next) => {
    if (err instanceof ValidationError) {
        err.validationErrors.body.forEach(error => {
            console.log(`Validation error: ${error.instancePath} ${error.message} because of ${JSON.stringify(error.params)}`);
        });
        return res.status(400).json(new BadRequestError('Invalid request data'));
    }

    return next(err);
});

http.createServer(app).listen(serverPort, function () {
    console.log('Your server is listening on port %d (http://localhost:%d)', serverPort, serverPort);
    console.log('Swagger-ui is available on http://localhost:%d/docs', serverPort);
});