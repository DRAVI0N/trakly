// Firebase web config for project trakly-drav.
// The apiKey is public web config, not a secret. Security comes from
// Firebase Auth + firestore.rules. Never put a real password in this file.
export const firebaseConfig = {
  apiKey: "AIzaSyAHuc17bDQNL2tWx40ThXG4JBjdLz66RPs",
  authDomain: "trakly-drav.firebaseapp.com",
  projectId: "trakly-drav",
  storageBucket: "trakly-drav.firebasestorage.app",
  messagingSenderId: "557368347317",
  appId: "1:557368347317:web:50e57582177d677b368cfc",
  measurementId: "G-J3VDTQP30M"
};

export const OWNER_EMAIL = "dravi00n@gmail.com";
export const configReady =
  !Object.values(firebaseConfig).some(v => String(v).includes("REPLACE_ME"));
