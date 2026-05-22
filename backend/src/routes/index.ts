import { Router } from 'express';
import authRoutes from './auth.js';
import usersRoutes from './users.js';
import studentsRoutes from './students.js';
import teachersRoutes from './teachers.js';
import classesRoutes from './classes.js';
import subjectsRoutes from './subjects.js';
import academicRoutes from './academic.js';
import attendanceRoutes from './attendance.js';
import gradesRoutes from './grades.js';
import commentsRoutes from './comments.js';
import financeRoutes from './finance.js';
import admissionsRoutes from './admissions.js';
import announcementsRoutes from './announcements.js';
import eventsRoutes from './events.js';
import riskRoutes from './risk.js';
import reportsRoutes from './reports.js';
import parentRoutes from './parent.js';
import dashboardRoutes from './dashboard.js';

const router = Router();

/**
 * Mount all API routes
 * These will be mounted at /api prefix in the main app
 */

// Authentication routes
router.use('/auth', authRoutes);

// User management routes
router.use('/users', usersRoutes);

// Academic management routes
router.use('/academic-years', academicRoutes);

// School management routes
router.use('/students', studentsRoutes);
router.use('/teachers', teachersRoutes);
router.use('/classes', classesRoutes);
router.use('/subjects', subjectsRoutes);

// Attendance and Grades
router.use('/attendance', attendanceRoutes);
router.use('/grades', gradesRoutes);
router.use('/comments', commentsRoutes);
router.use('/dashboard', dashboardRoutes);

// Finance
router.use('/finance', financeRoutes);

// Admissions, announcements, and events
router.use('/admissions', admissionsRoutes);
router.use('/announcements', announcementsRoutes);
router.use('/events', eventsRoutes);

// Risk management and reporting
router.use('/risk', riskRoutes);
router.use('/reports', reportsRoutes);

// Parent portal
router.use('/parent', parentRoutes);

export default router;
