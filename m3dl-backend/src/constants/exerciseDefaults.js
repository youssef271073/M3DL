const { MUSCLES } = require("./exercises");

const EXERCISE_DEFAULTS = {
  [MUSCLES.CHEST]: {
    sets: 2,
    reps: "8-12",
    restSeconds: 90
  },

  [MUSCLES.BACK]: {
    sets: 2,
    reps: "8-12",
    restSeconds: 90
  },

  [MUSCLES.LATS]: {
    sets: 2,
    reps: "8-12",
    restSeconds: 90
  },

  [MUSCLES.TRAPS]: {
    sets: 2,
    reps: "10-15",
    restSeconds: 75
  },

  [MUSCLES.BICEPS]: {
    sets: 2,
    reps: "10-15",
    restSeconds: 60
  },

  [MUSCLES.TRICEPS]: {
    sets: 2,
    reps: "10-15",
    restSeconds: 60
  },

  [MUSCLES.FOREARMS]: {
    sets: 2,
    reps: "12-20",
    restSeconds: 45
  },

  [MUSCLES.FRONT_DELTS]: {
    sets: 4,
    reps: "10-15",
    restSeconds: 60
  },

  [MUSCLES.SIDE_DELTS]: {
    sets: 4,
    reps: "10-15",
    restSeconds: 60
  },

  [MUSCLES.REAR_DELTS]: {
    sets: 4,
    reps: "12-15",
    restSeconds: 60
  },

  [MUSCLES.QUADS]: {
    sets: 3,
    reps: "8-12",
    restSeconds: 120
  },

  [MUSCLES.HAMSTRINGS]: {
    sets: 3,
    reps: "8-12",
    restSeconds: 90
  },

  [MUSCLES.GLUTES]: {
    sets: 3,
    reps: "10-15",
    restSeconds: 90
  },

  [MUSCLES.CALVES]: {
    sets: 3,
    reps: "12-20",
    restSeconds: 45
  },

  [MUSCLES.ABS]: {
    sets: 2,
    reps: "15-20",
    restSeconds: 30
  },

  [MUSCLES.OBLIQUES]: {
    sets: 2,
    reps: "15-20",
    restSeconds: 30
  },

  [MUSCLES.CARDIO]: {
    sets: 1,
    reps: "15-30 min",
    restSeconds: 0
  },

  [MUSCLES.RECOVERY]: {
    sets: 1,
    reps: "5-15 min",
    restSeconds: 0
  },

  [MUSCLES.MOBILITY]: {
    sets: 1,
    reps: "5-10 min",
    restSeconds: 0
  }
};

module.exports = EXERCISE_DEFAULTS;