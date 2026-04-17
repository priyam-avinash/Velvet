module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // worklets plugin MUST be listed last — replaces the old
      // 'react-native-reanimated/plugin' from Reanimated 3.
      'react-native-worklets/plugin',
    ],
  };
};
