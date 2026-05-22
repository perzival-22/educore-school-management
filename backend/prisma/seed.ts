import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Helper function to hash passwords
async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

// Sample data generators
const firstNames = {
  students: [
    "Amos", "Benjamin", "David", "Elijah", "Felix", "George", "Henry", "Isaac",
    "James", "Kenneth", "Liam", "Michael", "Nathan", "Oliver", "Patrick",
    "Quincy", "Robert", "Samuel", "Thomas", "Uwais",
    "Alice", "Beatrice", "Catherine", "Diana", "Esther", "Fiona", "Grace",
    "Hannah", "Iris", "Juliana", "Katherine", "Louisa", "Margaret", "Naomi",
    "Olivia", "Pamela", "Queen", "Rose", "Sarah", "Theresa"
  ],
  teachers: ["Kamau", "Kipchoge", "Koech", "Kinyua", "Kiplagat", "Kariuki"],
  parents: ["Mwangi", "Okonkwo", "Kimani", "Kipchoge", "Ondiek", "Kiplagat", "Kariuki", "Kiprotich"]
};

const lastNames = {
  students: [
    "Kipchoge", "Mureithi", "Kiplagat", "Kariuki", "Mwangi", "Ochieng", "Kipngetich",
    "Kiplagat", "Mwangi", "Okonkwo", "Kipchoge", "Koech", "Kinyua", "Nyambura",
    "Kiplagat", "Mureithi", "Ochieng", "Kipngetich", "Kimani", "Kiplagat"
  ],
  teachers: ["Kamau", "Kipchoge", "Koech", "Kinyua", "Kiplagat", "Kariuki"],
  parents: ["Mwangi", "Kipchoge", "Koech", "Kinyua", "Kiplagat", "Kariuki", "Ochieng", "Kimani"]
};

async function main() {
  console.log("Starting seed...");

  try {
    // Clean up existing data in reverse dependency order
    console.log("Cleaning up existing data...");
    await prisma.auditLog.deleteMany({});
    await prisma.syncQueue.deleteMany({});
    await prisma.document.deleteMany({});
    await prisma.riskFlag.deleteMany({});
    await prisma.receipt.deleteMany({});
    await prisma.payment.deleteMany({});
    await prisma.studentFeeAccount.deleteMany({});
    await prisma.feeStructure.deleteMany({});
    await prisma.comment.deleteMany({});
    await prisma.gradeItem.deleteMany({});
    await prisma.attendanceEntry.deleteMany({});
    await prisma.attendanceRecord.deleteMany({});
    await prisma.teacherAssignment.deleteMany({});
    await prisma.studentGuardian.deleteMany({});
    await prisma.enrollment.deleteMany({});
    await prisma.admission.deleteMany({});
    await prisma.event.deleteMany({});
    await prisma.announcement.deleteMany({});
    await prisma.term.deleteMany({});
    await prisma.class.deleteMany({});
    await prisma.subject.deleteMany({});
    await prisma.teacher.deleteMany({});
    await prisma.guardian.deleteMany({});
    await prisma.student.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.academicYear.deleteMany({});
    await prisma.school.deleteMany({});

    console.log("Data cleaned. Starting seed creation...\n");

    // 1. Create School
    console.log("Creating school...");
    const school = await prisma.school.create({
      data: {
        name: "Greenfield Academy",
        address: "Nairobi, Kenya",
        phone: "+254 722 123456",
        email: "admin@greenfield.ac.ke",
        logo: null,
        settings: {
          timezone: "Africa/Nairobi",
          currency: "KES"
        }
      }
    });
    console.log(`School created: ${school.name}`);

    // 2. Create Academic Year with Terms
    console.log("Creating academic year and terms...");
    const academicYear = await prisma.academicYear.create({
      data: {
        schoolId: school.id,
        name: "2025",
        startDate: new Date("2025-01-06"),
        endDate: new Date("2025-12-19"),
        isCurrent: true
      }
    });

    const term1 = await prisma.term.create({
      data: {
        academicYearId: academicYear.id,
        name: "Term 1",
        startDate: new Date("2025-01-06"),
        endDate: new Date("2025-04-18"),
        isCurrent: true
      }
    });

    const term2 = await prisma.term.create({
      data: {
        academicYearId: academicYear.id,
        name: "Term 2",
        startDate: new Date("2025-05-05"),
        endDate: new Date("2025-08-15"),
        isCurrent: false
      }
    });

    const term3 = await prisma.term.create({
      data: {
        academicYearId: academicYear.id,
        name: "Term 3",
        startDate: new Date("2025-09-01"),
        endDate: new Date("2025-12-19"),
        isCurrent: false
      }
    });

    console.log(`Academic year created: ${academicYear.name}`);
    console.log(`Terms created: ${term1.name}, ${term2.name}, ${term3.name}`);

    // 3. Create Users (Admin, Principal, Registrar, Bursar, Teachers, Parents)
    console.log("\nCreating users...");
    const defaultPassword = await hashPassword("password123");

    const adminUser = await prisma.user.create({
      data: {
        email: "admin@greenfield.ac.ke",
        password: defaultPassword,
        firstName: "John",
        lastName: "Kamau",
        role: "SUPER_ADMIN",
        schoolId: school.id
      }
    });

    const principalUser = await prisma.user.create({
      data: {
        email: "principal@greenfield.ac.ke",
        password: defaultPassword,
        firstName: "Mary",
        lastName: "Wanjiku",
        role: "SCHOOL_ADMIN",
        schoolId: school.id
      }
    });

    const registrarUser = await prisma.user.create({
      data: {
        email: "registrar@greenfield.ac.ke",
        password: defaultPassword,
        firstName: "Peter",
        lastName: "Ochieng",
        role: "REGISTRAR",
        schoolId: school.id
      }
    });

    const bursarUser = await prisma.user.create({
      data: {
        email: "bursar@greenfield.ac.ke",
        password: defaultPassword,
        firstName: "Grace",
        lastName: "Akinyi",
        role: "BURSAR",
        schoolId: school.id
      }
    });

    console.log("Admin users created");

    // Create Teacher Users
    const teacherEmails = [
      "mwangi@greenfield.ac.ke",
      "kipchoge@greenfield.ac.ke",
      "koech@greenfield.ac.ke",
      "kinyua@greenfield.ac.ke",
      "kiplagat@greenfield.ac.ke",
      "kariuki@greenfield.ac.ke"
    ];

    const teacherUsers = await Promise.all(
      teacherEmails.map((email, index) => {
        const firstName = firstNames.teachers[index];
        const lastName = lastNames.teachers[index];
        return prisma.user.create({
          data: {
            email,
            password: defaultPassword,
            firstName,
            lastName,
            role: "TEACHER",
            schoolId: school.id
          }
        });
      })
    );
    console.log(`${teacherUsers.length} teacher users created`);

    // Create Parent Users
    const parentEmails = [
      "parent1@greenfield.ac.ke",
      "parent2@greenfield.ac.ke",
      "parent3@greenfield.ac.ke",
      "parent4@greenfield.ac.ke",
      "parent5@greenfield.ac.ke",
      "parent6@greenfield.ac.ke",
      "parent7@greenfield.ac.ke",
      "parent8@greenfield.ac.ke"
    ];

    const parentUsers = await Promise.all(
      parentEmails.map((email, index) => {
        const firstName = firstNames.parents[index];
        const lastName = lastNames.parents[index];
        return prisma.user.create({
          data: {
            email,
            password: defaultPassword,
            firstName,
            lastName,
            role: "PARENT",
            schoolId: school.id
          }
        });
      })
    );
    console.log(`${parentUsers.length} parent users created`);

    // 4. Create Teacher Profiles
    console.log("\nCreating teacher profiles...");
    const departments = ["Mathematics", "English", "Science", "Kiswahili", "Social Studies", "Creative Arts"];

    const teachers = await Promise.all(
      teacherUsers.map((user, index) => {
        return prisma.teacher.create({
          data: {
            userId: user.id,
            schoolId: school.id,
            staffId: `TCH00${index + 1}`,
            department: departments[index],
            employmentStatus: "ACTIVE",
            isClassTeacher: false
          }
        });
      })
    );
    console.log(`${teachers.length} teacher profiles created`);

    // 5. Create Subjects
    console.log("Creating subjects...");
    const subjectNames = [
      { name: "Mathematics", code: "MATH" },
      { name: "English", code: "ENG" },
      { name: "Science", code: "SCI" },
      { name: "Kiswahili", code: "KISW" },
      { name: "Social Studies", code: "SS" },
      { name: "Creative Arts", code: "CA" },
      { name: "Physical Education", code: "PE" },
      { name: "CRE", code: "CRE" }
    ];

    const subjects = await Promise.all(
      subjectNames.map((subject) => {
        return prisma.subject.create({
          data: {
            schoolId: school.id,
            name: subject.name,
            code: subject.code,
            description: `${subject.name} subject`
          }
        });
      })
    );
    console.log(`${subjects.length} subjects created`);

    // 6. Create Classes
    console.log("Creating classes...");
    const classNames = [
      { name: "Grade 1A", level: "Grade 1", stream: "A" },
      { name: "Grade 1B", level: "Grade 1", stream: "B" },
      { name: "Grade 2A", level: "Grade 2", stream: "A" },
      { name: "Grade 2B", level: "Grade 2", stream: "B" },
      { name: "Grade 3A", level: "Grade 3", stream: "A" },
      { name: "Grade 3B", level: "Grade 3", stream: "B" },
      { name: "Grade 4A", level: "Grade 4", stream: "A" },
      { name: "Grade 4B", level: "Grade 4", stream: "B" }
    ];

    const classes = await Promise.all(
      classNames.map((cls, index) => {
        return prisma.class.create({
          data: {
            schoolId: school.id,
            academicYearId: academicYear.id,
            name: cls.name,
            level: cls.level,
            stream: cls.stream,
            classTeacherId: teachers[index % teachers.length].id
          }
        });
      })
    );
    console.log(`${classes.length} classes created with assigned class teachers`);

    // 7. Create Students
    console.log("Creating students...");
    const students = [];
    const studentCount = 52;
    const sportsOptions = [
      ["Football", "Athletics"],
      ["Netball"],
      ["Basketball", "Swimming"],
      ["Volleyball"],
      ["Chess"],
      ["Athletics"],
      []
    ];

    for (let i = 0; i < studentCount; i++) {
      const admissionNumber = `GFA-2025-${String(i + 1).padStart(3, "0")}`;
      const firstName = firstNames.students[i % firstNames.students.length];
      const lastName = lastNames.students[i % lastNames.students.length];
      const gender = i % 2 === 0 ? "MALE" : "FEMALE";
      const birthYear = 2013 + Math.floor(i / 8); // Ages 6-12 distributed across grades
      const dateOfBirth = new Date(`${birthYear}-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`);
      const currentClassId = classes[i % classes.length].id;

      const student = await prisma.student.create({
        data: {
          schoolId: school.id,
          admissionNumber,
          firstName,
          lastName,
          gender,
          dateOfBirth,
          enrollmentStatus: "ACTIVE",
          feeCategory: i % 8 === 0 ? "scholarship" : "standard",
          sports: sportsOptions[i % sportsOptions.length],
          currentClassId
        }
      });
      students.push(student);
    }

    console.log(`${students.length} students created`);

    // 8. Create Guardians and link to Parents
    console.log("Creating guardians and linking to parents...");
    const guardians = await Promise.all(
      parentUsers.map((user, index) => {
        return prisma.guardian.create({
          data: {
            schoolId: school.id,
            userId: user.id,
            firstName: user.firstName,
            lastName: user.lastName,
            relationship: index % 3 === 0 ? "Mother" : index % 3 === 1 ? "Father" : "Guardian",
            phone: `+254 7${Math.floor(Math.random() * 9)}${String(Math.floor(Math.random() * 10000000)).padStart(7, "0")}`,
            email: user.email,
            address: `House ${index + 1}, Nairobi`
          }
        });
      })
    );
    console.log(`${guardians.length} guardians created`);

    // Link students to guardians
    console.log("Linking students to guardians...");
    for (let i = 0; i < students.length; i++) {
      const guardianIndex = i % guardians.length;
      const isPrimary = i % 2 === 0;

      await prisma.studentGuardian.create({
        data: {
          studentId: students[i].id,
          guardianId: guardians[guardianIndex].id,
          isPrimary
        }
      });

      // Add secondary guardian for some students
      if (i % 3 === 0) {
        const secondaryGuardianIndex = (guardianIndex + 1) % guardians.length;
        await prisma.studentGuardian.create({
          data: {
            studentId: students[i].id,
            guardianId: guardians[secondaryGuardianIndex].id,
            isPrimary: false
          }
        });
      }
    }
    console.log("Students linked to guardians");

    // 9. Create Enrollments
    console.log("Creating enrollments...");
    for (const student of students) {
      await prisma.enrollment.create({
        data: {
          studentId: student.id,
          classId: student.currentClassId!,
          academicYearId: academicYear.id,
          status: "ACTIVE",
          enrolledAt: new Date("2025-01-06")
        }
      });
    }
    console.log(`${students.length} enrollments created`);

    // 10. Create Teacher Assignments
    console.log("Creating teacher assignments...");
    const assignments = [];

    for (const cls of classes) {
      // Assign 3-4 subjects per class
      const assignedSubjects = subjects.slice(0, 4);
      for (let subIdx = 0; subIdx < assignedSubjects.length; subIdx++) {
        const teacherIdx = (classes.indexOf(cls) + subIdx) % teachers.length;
        const assignment = await prisma.teacherAssignment.create({
          data: {
            teacherId: teachers[teacherIdx].id,
            classId: cls.id,
            subjectId: assignedSubjects[subIdx].id,
            academicYearId: academicYear.id
          }
        });
        assignments.push(assignment);
      }
    }
    console.log(`${assignments.length} teacher assignments created`);

    // 11. Create Attendance Records and Entries
    console.log("Creating attendance records...");
    const attendanceRecords = [];
    const startDate = new Date("2025-01-06");
    const daysToCreate = 10;

    for (let dayOffset = 0; dayOffset < daysToCreate; dayOffset++) {
      // Only create for weekdays
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + dayOffset);

      if (currentDate.getDay() === 0 || currentDate.getDay() === 6) continue; // Skip weekends

      // Create attendance records for first 4 classes
      for (let classIdx = 0; classIdx < 4; classIdx++) {
        const attendanceRecord = await prisma.attendanceRecord.create({
          data: {
            classId: classes[classIdx].id,
            date: currentDate,
            teacherId: teachers[classIdx].id,
            syncStatus: "SYNCED",
            academicYearId: academicYear.id,
            termId: term1.id
          }
        });
        attendanceRecords.push(attendanceRecord);

        // Create attendance entries for students in this class
        const classStudents = students.filter(s => s.currentClassId === classes[classIdx].id);
        for (const student of classStudents) {
          const statuses = ["PRESENT", "ABSENT", "LATE", "EXCUSED"];
          const randomStatus = statuses[Math.floor(Math.random() * statuses.length)];
          const probability = Math.random();

          let status: "PRESENT" | "ABSENT" | "LATE" | "EXCUSED" = "PRESENT";
          if (probability < 0.85) {
            status = "PRESENT";
          } else if (probability < 0.90) {
            status = "LATE";
          } else if (probability < 0.98) {
            status = "ABSENT";
          } else {
            status = "EXCUSED";
          }

          await prisma.attendanceEntry.create({
            data: {
              attendanceRecordId: attendanceRecord.id,
              studentId: student.id,
              status,
              notes: status !== "PRESENT" ? "See admin" : undefined
            }
          });
        }
      }
    }
    console.log(`${attendanceRecords.length} attendance records created with entries`);

    // 12. Create Grade Items
    console.log("Creating grade items...");
    const gradeCount = 20;
    const gradedSubjects = subjects.slice(0, 3); // Math, English, Science

    for (let i = 0; i < gradeCount; i++) {
      const student = students[i];
      const subject = gradedSubjects[i % gradedSubjects.length];
      const studentClass = classes.find(c => c.id === student.currentClassId);
      if (!studentClass) continue;

      const teacher = teachers[i % teachers.length];

      const assignmentScore = Math.random() * 10;
      const catScore = Math.random() * 20;
      const midtermScore = Math.random() * 30;
      const finalScore = Math.random() * 40;
      const totalScore = assignmentScore + catScore + midtermScore + finalScore;

      let grade = "A";
      if (totalScore >= 80) grade = "A";
      else if (totalScore >= 70) grade = "B";
      else if (totalScore >= 60) grade = "C";
      else if (totalScore >= 50) grade = "D";
      else grade = "E";

      await prisma.gradeItem.create({
        data: {
          studentId: student.id,
          subjectId: subject.id,
          classId: studentClass.id,
          academicYearId: academicYear.id,
          termId: term1.id,
          teacherId: teacher.id,
          assignmentScore: Math.round(assignmentScore * 10) / 10,
          catScore: Math.round(catScore * 10) / 10,
          midtermScore: Math.round(midtermScore * 10) / 10,
          finalScore: Math.round(finalScore * 10) / 10,
          totalScore: Math.round(totalScore * 10) / 10,
          grade,
          teacherComment: ["Excellent work!", "Good effort", "Needs improvement", "Very good", "Keep it up!"][i % 5]
        }
      });
    }
    console.log(`${gradeCount} grade items created`);

    // 13. Create Fee Structures
    console.log("Creating fee structures...");
    const feeStructures = await Promise.all([
      prisma.feeStructure.create({
        data: {
          schoolId: school.id,
          academicYearId: academicYear.id,
          termId: term1.id,
          feeCategory: "standard",
          amount: 15000,
          description: "Standard tuition fee"
        }
      }),
      prisma.feeStructure.create({
        data: {
          schoolId: school.id,
          academicYearId: academicYear.id,
          termId: term1.id,
          feeCategory: "scholarship",
          amount: 12000,
          description: "Scholarship fee"
        }
      })
    ]);
    console.log(`${feeStructures.length} fee structures created`);

    // 14. Create Student Fee Accounts
    console.log("Creating student fee accounts...");
    const studentFeeAccounts = [];

    for (const student of students) {
      const feeCategory = student.feeCategory || "standard";
      const feeStructure = feeStructures.find(fs => fs.feeCategory === feeCategory);
      if (!feeStructure) continue;

      const expectedAmount = feeStructure.amount;
      let balance = expectedAmount;
      let discount = 0;

      // Add discount for scholarship students
      if (feeCategory === "scholarship") {
        discount = 2000;
        balance = expectedAmount - discount;
      }

      const account = await prisma.studentFeeAccount.create({
        data: {
          studentId: student.id,
          academicYearId: academicYear.id,
          termId: term1.id,
          expectedAmount: expectedAmount,
          discount: discount,
          balance: balance
        }
      });
      studentFeeAccounts.push(account);
    }
    console.log(`${studentFeeAccounts.length} student fee accounts created`);

    // 15. Create Payments
    console.log("Creating payments...");
    const paymentMethods = ["CASH", "BANK", "MOBILE"];
    const paymentCount = 25;

    for (let i = 0; i < paymentCount; i++) {
      const account = studentFeeAccounts[i % studentFeeAccounts.length];
      const paymentMethod = paymentMethods[i % paymentMethods.length];
      const amount = Math.random() > 0.5 ? account.expectedAmount : account.expectedAmount * 0.5;

      const payment = await prisma.payment.create({
        data: {
          studentFeeAccountId: account.id,
          amount: amount,
          paymentMethod: paymentMethod as any,
          reference: `REF-${Date.now()}-${i}`,
          receivedByUserId: bursarUser.id,
          notes: "Term fee payment",
          paidAt: new Date("2025-01-15")
        }
      });

      // Update the account balance
      const newBalance = account.balance - amount;
      await prisma.studentFeeAccount.update({
        where: { id: account.id },
        data: { balance: newBalance < 0 ? 0 : newBalance }
      });
    }
    console.log(`${paymentCount} payments created`);

    // 16. Create Receipts
    console.log("Creating receipts...");
    const payments = await prisma.payment.findMany({ take: paymentCount });

    for (let i = 0; i < payments.length; i++) {
      const receiptNumber = `RCP-2025-${String(i + 1).padStart(3, "0")}`;
      await prisma.receipt.create({
        data: {
          paymentId: payments[i].id,
          receiptNumber,
          issuedByUserId: bursarUser.id,
          issuedAt: payments[i].paidAt
        }
      });
    }
    console.log(`${payments.length} receipts created`);

    // 17. Create Announcements
    console.log("Creating announcements...");
    const announcements = await Promise.all([
      prisma.announcement.create({
        data: {
          schoolId: school.id,
          title: "Term 1 Examinations Schedule",
          content: "The Term 1 examinations will commence on April 7, 2025. Parents are requested to ensure students are well prepared.",
          authorId: principalUser.id,
          isPublic: true,
          publishedAt: new Date("2025-01-20")
        }
      }),
      prisma.announcement.create({
        data: {
          schoolId: school.id,
          title: "Parents Day Notice",
          content: "Parents day will be held on Friday, April 11, 2025. All parents are invited to visit the school and meet teachers.",
          authorId: principalUser.id,
          isPublic: true,
          publishedAt: new Date("2025-02-10")
        }
      }),
      prisma.announcement.create({
        data: {
          schoolId: school.id,
          title: "School Fees Reminder",
          content: "All outstanding fees must be settled by April 15, 2025. Please process your payments immediately.",
          authorId: bursarUser.id,
          isPublic: true,
          publishedAt: new Date("2025-02-01")
        }
      }),
      prisma.announcement.create({
        data: {
          schoolId: school.id,
          title: "New School Rules and Regulations",
          content: "New school rules have been introduced. All students must adhere to the code of conduct.",
          authorId: principalUser.id,
          isPublic: true,
          publishedAt: new Date("2025-01-10")
        }
      })
    ]);
    console.log(`${announcements.length} announcements created`);

    // 18. Create Events
    console.log("Creating events...");
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysFromNow = (days: number) => {
      const date = new Date(today);
      date.setDate(date.getDate() + days);
      return date;
    };

    const events = await Promise.all([
      prisma.event.create({
        data: {
          schoolId: school.id,
          title: "Parents Day",
          description: "A day for parents to meet teachers and discuss student progress",
          startDate: daysFromNow(14),
          endDate: daysFromNow(14),
          location: "School premises",
          isPublic: true,
          createdByUserId: principalUser.id
        }
      }),
      prisma.event.create({
        data: {
          schoolId: school.id,
          title: "Sports Day",
          description: "Annual inter-house sports competition",
          startDate: daysFromNow(30),
          endDate: daysFromNow(30),
          location: "School field",
          isPublic: true,
          createdByUserId: principalUser.id
        }
      }),
      prisma.event.create({
        data: {
          schoolId: school.id,
          title: "Science Fair",
          description: "Students showcase their science projects",
          startDate: daysFromNow(45),
          endDate: daysFromNow(46),
          location: "Science block",
          isPublic: true,
          createdByUserId: principalUser.id
        }
      }),
      prisma.event.create({
        data: {
          schoolId: school.id,
          title: "Term 1 Closing",
          description: "End of term ceremony and school closing",
          startDate: daysFromNow(75),
          endDate: daysFromNow(75),
          location: "Assembly hall",
          isPublic: true,
          createdByUserId: principalUser.id
        }
      }),
      prisma.event.create({
        data: {
          schoolId: school.id,
          title: "Staff Meeting",
          description: "Meeting to discuss term progress and plans",
          startDate: daysFromNow(20),
          endDate: daysFromNow(20),
          location: "Staff room",
          isPublic: false,
          createdByUserId: principalUser.id
        }
      })
    ]);
    console.log(`${events.length} events created`);

    // 19. Create Admissions
    console.log("Creating admission applications...");
    const admissionStatuses = ["INQUIRY", "DOCUMENTS_PENDING", "APPROVED", "ENROLLED", "WITHDRAWN"];
    const admissions = [];

    for (let i = 0; i < 5; i++) {
      const status = admissionStatuses[i % admissionStatuses.length];
      const admissionFirstName = firstNames.students[(i + 20) % firstNames.students.length];
      const admissionLastName = lastNames.students[(i + 20) % lastNames.students.length];
      const admission = await prisma.admission.create({
        data: {
          schoolId: school.id,
          firstName: admissionFirstName,
          lastName: admissionLastName,
          gender: i % 2 === 0 ? "MALE" : "FEMALE",
          dateOfBirth: new Date(`2019-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`),
          guardianName: `Guardian ${i + 1}`,
          guardianPhone: `+254 7${Math.floor(Math.random() * 9)}${String(Math.floor(Math.random() * 10000000)).padStart(7, "0")}`,
          guardianEmail: `guardian${i + 1}@email.com`,
          classAppliedFor: "Grade 1A",
          status: status as any,
          notes: `Application for admission to Grade 1`,
          processedByUserId: status === "INQUIRY" ? null : registrarUser.id
        }
      });
      admissions.push(admission);
    }
    console.log(`${admissions.length} admission applications created`);

    // 20. Create Risk Flags
    console.log("Creating risk flags...");
    const riskFlags = [];

    // Flag students for chronic absenteeism
    for (let i = 0; i < 2; i++) {
      const flag = await prisma.riskFlag.create({
        data: {
          studentId: students[i].id,
          reason: "Chronic Absenteeism",
          severity: "HIGH",
          details: {
            absenceCount: 12,
            period: "Term 1"
          },
          isReviewed: true,
          reviewedByUserId: registrarUser.id,
          reviewNotes: "Parent meeting scheduled",
          flaggedAt: new Date("2025-02-15")
        }
      });
      riskFlags.push(flag);
    }

    // Flag students for overdue fees
    for (let i = 2; i < 4; i++) {
      const flag = await prisma.riskFlag.create({
        data: {
          studentId: students[i].id,
          reason: "Overdue Fees",
          severity: "MEDIUM",
          details: {
            amountDue: 7500,
            daysOverdue: 45
          },
          isReviewed: false,
          reviewedByUserId: null,
          flaggedAt: new Date("2025-02-01")
        }
      });
      riskFlags.push(flag);
    }

    console.log(`${riskFlags.length} risk flags created`);

    // 21. Create Comments
    console.log("Creating student comments...");
    const commentTypes = ["ACADEMIC", "BEHAVIOR", "ATTENDANCE", "INTERNAL"];
    const comments = [];

    for (let i = 0; i < 8; i++) {
      const student = students[i];
      const commentType = commentTypes[i % commentTypes.length];
      const isVisibleToParent = commentType !== "INTERNAL";

      const comment = await prisma.comment.create({
        data: {
          studentId: student.id,
          authorId: teachers[i % teachers.length].userId,
          type: commentType as any,
          content: [
            "Excellent progress in class",
            "Needs to improve homework submission",
            "Very well behaved student",
            "Struggles with mathematics",
            "Great interaction with peers",
            "Requires more attention in lessons"
          ][i % 6],
          termId: term1.id,
          isVisibleToParent
        }
      });
      comments.push(comment);
    }
    console.log(`${comments.length} comments created`);

    // 22. Create Audit Logs
    console.log("Creating audit logs...");
    const auditLogs = [];

    for (let i = 0; i < 5; i++) {
      const log = await prisma.auditLog.create({
        data: {
          userId: [adminUser.id, principalUser.id, registrarUser.id, bursarUser.id][i % 4],
          action: [
            "CREATE",
            "UPDATE",
            "DELETE",
            "VIEW",
            "LOGIN"
          ][i % 5],
          entity: [
            "Student",
            "User",
            "Payment",
            "Announcement",
            "Grade"
          ][i % 5],
          entityId: students[i].id,
          details: {
            timestamp: new Date(),
            operation: "Seed operation"
          },
          ipAddress: "127.0.0.1"
        }
      });
      auditLogs.push(log);
    }
    console.log(`${auditLogs.length} audit logs created`);

    console.log("\n===========================================");
    console.log("SEED DATA CREATION COMPLETED SUCCESSFULLY!");
    console.log("===========================================");
    console.log("\nSummary:");
    console.log(`- School: 1`);
    console.log(`- Academic Year: 1 with 3 terms`);
    console.log(`- Users: 18 (4 admin, 6 teachers, 8 parents)`);
    console.log(`- Teachers: 6`);
    console.log(`- Subjects: 8`);
    console.log(`- Classes: 8`);
    console.log(`- Students: ${students.length}`);
    console.log(`- Guardians: ${guardians.length}`);
    console.log(`- Enrollments: ${students.length}`);
    console.log(`- Teacher Assignments: ${assignments.length}`);
    console.log(`- Attendance Records: ${attendanceRecords.length}`);
    console.log(`- Grade Items: ${gradeCount}`);
    console.log(`- Fee Structures: 2`);
    console.log(`- Student Fee Accounts: ${studentFeeAccounts.length}`);
    console.log(`- Payments: ${paymentCount}`);
    console.log(`- Receipts: ${payments.length}`);
    console.log(`- Announcements: 4`);
    console.log(`- Events: 5`);
    console.log(`- Admissions: 5`);
    console.log(`- Risk Flags: ${riskFlags.length}`);
    console.log(`- Comments: ${comments.length}`);
    console.log(`- Audit Logs: ${auditLogs.length}`);
    console.log("\nDefault password for all users: password123");

  } catch (error) {
    console.error("Error during seed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
