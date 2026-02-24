const dayjs = require('dayjs');
const isSameOrBefore = require('dayjs/plugin/isSameOrBefore');
dayjs.extend(isSameOrBefore);

class Review{    
    constructor(filmId, reviewerId, completed, status, acceptExpiration, reviewDate, rating, review) {
        this.filmId = filmId;
        this.reviewerId = reviewerId;
        this.completed = completed;
        this.status = status;
        this.acceptExpiration = acceptExpiration;
        if(status === 'pending' && dayjs().isAfter(dayjs(acceptExpiration)))
            this.status = 'canceled';
        if(reviewDate)
            this.reviewDate = reviewDate;
        if(rating)
            this.rating = rating;
        if(review)
            this.review = review;
        
        this.self =  `/api/films/public/${this.filmId}/reviews/${this.reviewerId}`;
    }
}

module.exports = Review;


