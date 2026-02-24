## REST APIs Implementation

### Structure
Folders of `Rest API Implementation` are:
- **components**: it contains all components like film, review, user, etc.
- **controllers**: it contains all the REST controllers that are called by index.js
- **database**: it contains the database file and a .txt with all users credentials.
- **schema**: JSON schemas for validation.
- **service**: service code that interacts with the db and that is called by controllers.
- **utils**: it contains constants and other utilities.

### How to run the server
To run the server you should complete a sequence of steps:
1. Make sure to be in the `Rest API implementation` folder, so from the root directory execute 
    ```
    cd "Rest API Implementation"
    ```
2. Run the server through the command
    ```
    npm run dev
    ```
Now the server is listening on `http://localhost:3001`

### JSON schemas
The review JSON schema changed adding some properties:
- **status**: the status of the review. It can be "pending", "accepted" or "canceled"
- **acceptExpiration**: the date before which the review can be accepted by the reviewer.

### New API
Some API has been introduced:
- **PATCH /api/films/public/{filmId}/reviews/{reviewerId}**: it allows an invited user to accept a review he has been invited to review.
**PATCH /api/films/public/{filmId}/reviews/pending**: it allows to accept all the pending invitations.
- **GET /api/users/{userId}/invitations**: it allows the logged-in user to retrieve all his pending review invitations.

### Legacy review API
All the already existing reviews API has been modified accordingly to support the `status` and the `accpetExpiration`, in particular:
- **GET /films/public/:filmId/reviews/:reviewerId**: if the logged-in user is the owner of the film then he has access also to the status and the acceptExpiration. If the user is not logged or he is not the owner of the film then he has not access to those extra information.
- **GET /films/public/:filmId/reviews**: right now only the owner of the film can call this endpoint.
- **POST /films/public/:filmId/reviews**: right now to issue a review for a film acceptance expiration must be provided. 

### Design choices
1. **Review expiration**: in */services* a scheduled task has been implemented in order to check in the db every minute to change expired reviews to `canceled`.