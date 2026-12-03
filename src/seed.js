// ADDITION: demo seed data, built only through diagram methods where one exists.
import { Student, Staff } from './domain/User.js';
import { TaskTemplate, LessonPlan } from './domain/Template.js';
import { ScoringPolicy } from './domain/Scoring.js';
import { StaffRole } from './domain/enums.js';
import { store } from './store.js';

export function seed() {
  store.scoringPolicy = new ScoringPolicy(); // diagram defaults: 10 / 5 / 3

  const rivera = new Staff('Prof. Dana Rivera', 'rivera@example.edu', StaffRole.INSTRUCTOR);
  const sam = new Staff('Sam Lee (TA)', 'sam.lee@example.edu', StaffRole.TA);
  const students = [
    ['Ava Chen', 'ava@example.edu'],
    ['Ben Okafor', 'ben@example.edu'],
    ['Carla Diaz', 'carla@example.edu'],
    ['Dev Patel', 'dev@example.edu'],
    ['Emma Rossi', 'emma@example.edu'],
    ['Felix Nguyen', 'felix@example.edu'],
  ].map(([n, e]) => new Student(n, e));
  store.users.push(rivera, sam, ...students);

  const course = rivera.createCourse('CS 101: Intro to Programming', 'Fall 2026');
  course.addAssistant(sam);
  rivera.enrollStudents(course, students);

  const tasks = [
    ['Set up your environment', 'Install the editor and run the starter project.', '"Hello, world!" prints in the terminal.', 5],
    ['Variables & types', 'Complete exercises 1-4 in variables.py.', 'All variables tests pass.', 10],
    ['Loops', 'Write a loop that prints the first 10 squares, then FizzBuzz.', 'FizzBuzz output matches the sample.', 10],
    ['Functions', 'Refactor FizzBuzz into a reusable function with a parameter.', 'fizzbuzz(n) tests pass.', 15],
  ].map(([title, desc, crit, mins]) => new TaskTemplate(title, title, desc, crit, mins));
  tasks.forEach((t) => rivera.createTemplate(t));

  const plan = new LessonPlan('Intro Lab');
  tasks.slice(0, 3).forEach((t, i) => plan.addTask(t, i + 1));
  rivera.createTemplate(plan);
}
