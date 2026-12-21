export interface QuickHelpAction {
  id: string;
  title: string;
  description: string;
  to: string;
  buttonLabel: string;
}

export const QUICK_HELP_ACTIONS: ReadonlyArray<QuickHelpAction> = [
  {
    id: 'chat',
    title: 'Ask the AI Assistant',
    description: 'Type any drug or treatment question to get an answer from the Ghana STG book. Costs 1 credit per question.',
    to: '/chat',
    buttonLabel: 'Open AI Chat',
  },
  {
    id: 'tests',
    title: 'Take a Practice Test',
    description: 'Pick a multiple-choice test or drug name drill. Answer at your own pace and see your score right away.',
    to: '/tests',
    buttonLabel: 'Open Tests',
  },
  {
    id: 'modules',
    title: 'Read Short Courses',
    description: 'Open any course, read the step-by-step lessons, and take the quiz at the end. Score 70% or higher to pass.',
    to: '/modules',
    buttonLabel: 'Open Courses',
  },
  {
    id: 'cases',
    title: 'Solve Patient Cases',
    description: 'Read a patient story, write your diagnosis and treatment plan, and get instant feedback.',
    to: '/cases',
    buttonLabel: 'Open Cases',
  },
  {
    id: 'pricing',
    title: 'Buy Credits (MoMo or Card)',
    description: 'Choose a credit pack and pay with MTN MoMo, Telecel Cash, or Bank Card through Selar.',
    to: '/pricing',
    buttonLabel: 'Buy Credits',
  },
  {
    id: 'profile',
    title: 'Account & Support',
    description: 'Check your credit balance, study history, leaderboard rank, or send us a message if you need help.',
    to: '/profile',
    buttonLabel: 'Open Profile',
  },
];

export const LANDING_FAQ_ITEMS: ReadonlyArray<{
  id: string;
  question: string;
  answer: string;
}> = [
  {
    id: 'signup',
    question: 'How do I create an account?',
    answer:
      'Tap "Create Free Account" at the top of this page. Enter your name, pick your role (Student, Teacher, or Intern), select your school or hospital, enter your email, and choose a password. It takes about 1 minute and gives you 10 free credits.',
  },
  {
    id: 'login',
    question: 'How do I log in next time?',
    answer:
      'Tap "Log In" at the top right of this page. Enter the same email and password you used when signing up. If you forget your password, tap "Forgot password?" on the login screen to receive a reset link by email.',
  },
  {
    id: 'tests',
    question: 'How do I take a test or read a course?',
    answer:
      'Once you are logged in, tap "Tests" in the bottom menu to take multiple-choice exams or drug name drills. Tap "Courses" to read short Ghana STG lessons and take the quiz at the end.',
  },
  {
    id: 'credits',
    question: 'How do credits work and how do I buy more?',
    answer:
      'Every new account starts with 10 free credits. Asking an AI question uses 1 credit, unlocking a patient case uses 5 credits, and case grading is free. To add more, tap your credit balance at the top of the app and pay with MTN MoMo, Telecel Cash, or Bank Card via Selar.',
  },
  {
    id: 'device',
    question: 'Does this work on my phone?',
    answer:
      'Yes. Everything works right inside your phone browser or on a laptop. Just scroll down to read and tap the buttons at the bottom of the screen to move around the app.',
  },
];
