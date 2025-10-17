const path = require('path');

module.exports = {
  webpack: {
    configure: (webpackConfig) => {
      // Find the CSS rule that includes postcss-loader
      const cssRule = webpackConfig.module.rules.find(rule => 
        rule.oneOf && rule.oneOf.some(oneOfRule => 
          oneOfRule.use && oneOfRule.use.some(use => 
            use.loader && use.loader.includes('postcss-loader')
          )
        )
      );

      if (cssRule) {
        cssRule.oneOf.forEach(oneOfRule => {
          if (oneOfRule.use) {
            oneOfRule.use.forEach(use => {
              if (use.loader && use.loader.includes('postcss-loader')) {
                // Override postcss-loader options to use our config
                use.options = {
                  postcssOptions: {
                    config: path.resolve(__dirname, 'postcss.config.js')
                  }
                };
              }
            });
          }
        });
      }

      return webpackConfig;
    }
  }
};