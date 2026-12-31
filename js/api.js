/* The only file that talks to other services over the internet. Pages call RIUP.api and never use fetch directly.

   There are no such calls yet: searching for exercises, meals and tasks looks through the coach's own library in js/data.js.
   When one is added, it goes here as one clear function that returns plain data in the shapes of DATA_MODEL.md, for example:

     const searchExercises = async (text) => [{ exercise: "Back squat" }]

   Keep secret keys out of this file: everyone who opens the app can read it. Calls that need one go through the backend. */
(() => {
  "use strict";

  RIUP.api = {};
})();
