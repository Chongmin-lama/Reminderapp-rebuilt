/** @type {import("tailwindcss").Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./src/app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./src/components/**/*.{js,jsx,ts,tsx}",
  ],

  presets: [require("nativewind/preset")],

  theme: {
    extend: {
      colors: {
        primary: "#123F4A",
        action: "#256F68",
        support: "#E5F1EE",
        background: "#F6F8F7",
        text: "#182523",
        brand: {
          navy: "#123F4A",
          blue: "#256F68",
          aqua: "#E5F1EE",
          background: "#F6F8F7",
          text: "#182523",
          success: "#2F7D5B",
          warning: "#B26A1B",
          error: "#BA4642",
        },
      },
    },
  },

  plugins: [],
};
