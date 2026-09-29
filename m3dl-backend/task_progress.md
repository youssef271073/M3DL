# Sprint 13.1 — M3DL Rule-Based Workout Engine

## Implementation Checklist

### Phase 1: Prisma Schema & Migration
- [x] Analyze existing schema (Exercise, Plan, TraineeProfile, etc.)
- [x] Create migration SQL file for new tables (WorkoutTemplate, TemplateDay, MovementPattern, ExerciseAlternative, GeneratedWorkout, GeneratedWorkoutDay, GeneratedExercise, ExerciseAudit)
- [ ] Run migration

### Phase 2: Data Files
- [x] Create movement patterns database JSON (11 patterns)
- [x] Create workout templates JSON (5 templates)
- [ ] Add exercises-to-movement-pattern mapping to Exercise table

### Phase 3: Engine Modules
- [x] Create profile-analyzer.service.js
- [x] Create template-selector.service.js
- [x] Create movement-pattern-builder.service.js
- [x] Create exercise-selector.service.js
- [x] Create alternative-resolver.service.js
- [x] Create volume-distributor.service.js
- [x] Create workout-validator.service.js
- [x] Create workout-saver.service.js

### Phase 4: Engine Orchestrator & API
- [x] Create workout-engine.service.js (orchestrator)
- [x] Create generator.controller.js (rule-based replacement)
- [x] Add routes: POST /api/workouts/generate, POST /api/workouts/starter, GET /api/workouts/current, GET /api/workouts/history, GET /api/engine/templates, GET /api/engine/movement-patterns, GET /api/engine/audit
- [x] Register route in routes/index.js

### Phase 5: Run Migration & Test
- [x] Apply migration to database (all 8 tables created + Exercise columns added)
- [x] Test full pipeline (31/31 tests passed)
- [x] Verify deterministic output (identical inputs produce identical outputs)
