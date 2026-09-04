module.exports = function (config) {
  config.set({
    frameworks: ['jasmine', 'karma-typescript'],
    plugins: [
      require('karma-jasmine'),
      require('karma-typescript'),
      require('karma-jasmine-html-reporter'),
      require('karma-firefox-launcher'),
    ],
    files: [{ pattern: 'src/**/*.ts' }],
    preprocessors: {
      'src/**/*.ts': ['karma-typescript'],
    },
    karmaTypescriptConfig: {
      tsconfig: './tsconfig.jasmine.json',
    },
    browsers: ['Firefox'],
    singleRun: false,
    autoWatch: true,
    reporters: ['progress', 'kjhtml'],
    client: {
      clearContext: false,
    },
  });
};