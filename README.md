# Smart Hostel Gate
### Smart Hostel Management & Security System

**Version:** V16  
**Project Type:** Front-End Web Application Prototype  
**Technologies:** HTML, CSS, JavaScript, LocalStorage

---

## 1. Project Overview

Smart Hostel Gate is a digital hostel management and security system designed to simplify student attendance, hostel gate-pass management, parent/guardian verification, and security operations.

The application provides dedicated workspaces for Students, Parents/Guardians, Wardens, Hostel Security, College Security, and Administrators.

It uses unique student roll numbers to maintain separate student profiles and records. It also provides structured approval workflows, roommate attendance verification, parent pickup management, and student movement tracking.

## 2. Key Features

### 2.1 Student Management
- Unique student profiles using roll numbers.
- Exact roll-number-based profile loading.
- Individual student data isolation.
- Student details and photo management.
- Automatic roommate identification using hostel block and room number.

### 2.2 Daily Attendance Management
- Individual student Present/Absent self-attendance.
- Date-wise attendance records.
- Independent roommate attendance reporting.
- Students can Confirm or Disagree with roommate reports.
- Warden/Admin dashboards with room-wise status indicators and answer counts.

### 2.3 Digital Gate-Pass Management
- Student outing pass requests.
- Exit date and time recording.
- Expected return date and time recording.
- Individual gate-pass timelines.
- Active movement tracking.
- Completed and rejected passes moved to History.

### 2.4 Parent and Guardian Management
- Student-linked guardian profiles.
- Guardian information viewing and editing.
- Dedicated parent workspace.
- Parent visit and pickup requests.
- Gate-pass submission directly from guardian profiles.

### 2.5 Parent Visit and Pickup

**Parent Visit Workflow**

College Security Entry → Warden Approval → College Security Exit

**Parent Pickup Workflow**

College Security Entry → Hostel Security → Warden Approval → College Security Exit

Parent pickup automatically creates a linked student movement pass.

### 2.6 Forgotten Gate-Pass Recovery (V16)

Parents who have already entered the hostel area without collecting a pass at the college gate can use the forgotten-pass workflow.

**Workflow**

Hostel Security → Warden Approval → College Security Exit

The linked student movement pass also follows the applicable exception workflow during parent pickup.

### 2.7 Role-Based Workspaces

| User Role | Main Responsibilities |
|---|---|
| Student | Profile, attendance, roommate verification and gate passes |
| Parent/Guardian | Linked student details, guardian records, visits and pickup |
| Warden | Requests awaiting Warden approval |
| Hostel Security | Passes reaching the hostel checkpoint |
| College Security | Passes reaching the college checkpoint |
| Admin | Attendance monitoring and administrative views |

### 2.8 Live Status and History
- Student-specific movement timelines.
- Active passes remain visible until movement completion.
- Completed movements disappear from active queues.
- Completed and rejected records remain in History.
- Previous entry and exit events are maintained in historical logs.

---

## 3. Workflow Architecture

### Student Attendance

Student Self-Attendance → Roommate Reporting → Student Confirmation/Disagreement → Warden/Admin Monitoring

### Student Gate Pass

Student Request → Applicable Approval Stages → Movement Completion → History

### Parent Visit

College Security Entry → Warden → College Security Exit

### Parent Pickup

College Security Entry → Hostel Security → Warden → College Security Exit

### Forgotten Parent Pass

Hostel Security → Warden → College Security Exit

---

## 4. Technology Stack

| Technology | Usage |
|---|---|
| HTML5 | Application structure |
| CSS3 | User interface and styling |
| JavaScript | Application logic and workflows |
| LocalStorage | Local browser data persistence |
| Visual Studio Code | Development environment |
| Live Server | Local application execution |
| Git | Version control |
| GitHub | Source code hosting |

---

## 5. Project Structure

```text
Smart-Hostel-Gate/
│
├── index.html
├── styles.css
├── app.js
├── README.md
└── .gitignore
```

| File | Description |
|---|---|
| index.html | Main application interface |
| styles.css | Application design and styling |
| app.js | Application logic and functionality |
| README.md | Project documentation |
| .gitignore | Git ignored files, if configured |

---

## 6. How to Run the Project

### Requirements
- Visual Studio Code
- Google Chrome or another modern browser
- VS Code Live Server extension

### Step 1: Clone the Repository

```bash
git clone https://github.com/Akshatacosma/Smart-Hostel-Gate.git
```

### Step 2: Open the Project Folder

```bash
cd Smart-Hostel-Gate
```

### Step 3: Open in VS Code

```bash
code .
```

### Step 4: Run the Application

1. Open `index.html` in VS Code.
2. Right-click inside the editor.
3. Select **Open with Live Server**.
4. The application opens in your browser.

---

## 7. Data Management

The current version uses browser LocalStorage for local data persistence.

Important data-handling features include:

- Student records associated with unique roll numbers.
- Attendance records separated by date and student roll number.
- Roommates identified using the same hostel block and room number.
- Guardian records linked to individual students.
- Gate passes with individual movement timelines.
- A separate LocalStorage namespace introduced in V14.

**Note:** LocalStorage is browser-specific. It does not provide centralized institutional data storage or production-grade security.

---

## 8. Prototype Limitations

This project is currently a front-end/localStorage prototype.

A production-ready deployment would require:

- Backend server and database integration.
- Secure authentication and server-side Role-Based Access Control (RBAC).
- Verified institutional student and room records.
- Secure photo storage.
- Signed and expiring QR codes.
- Server-side approval and workflow enforcement.
- Real camera capture and QR verification.
- Centralized and synchronized attendance.
- Parent/student notifications.
- Immutable audit logging.

---

## 9. Future Enhancements

- Backend development using Node.js or an equivalent framework.
- Database integration using MySQL or PostgreSQL.
- Secure authentication and authorization.
- QR-based gate verification.
- Real-time attendance and movement synchronization.
- Email and SMS notifications.
- Mobile application for students and parents.
- Administrative analytics and reporting dashboard.
- Cloud deployment and secure backups.

---

## 10. Version History

| Version | Improvements |
|---|---|
| V12 | Student identity isolation, roommate identification, attendance reporting, individual pass timelines and checkpoint-specific access. |
| V14 | Date-wise attendance, roommate confirmation, parent workspace, parent visit/pickup workflows and new LocalStorage namespace. |
| V16 | Guardian-profile pass submission, forgotten college-gate pass recovery and linked student movement exception workflow. |

---

## 11. Developer Information

**Developer:** Akshata

**GitHub:** [@Akshatacosma](https://github.com/Akshatacosma)

**Repository:** [Smart-Hostel-Gate](https://github.com/Akshatacosma/Smart-Hostel-Gate)

**Current Version:** V16

---

## 12. License

This project is currently an educational and development prototype. Licensing terms can be established before public distribution.

---

**Smart Hostel Gate**

*Making Hostel Management Smarter, Safer, and More Efficient.*
