import type { ForgeConfig } from '@electron-forge/shared-types';
import { WebpackPlugin } from '@electron-forge/plugin-webpack';
import type { Configuration as WebpackConfiguration } from 'webpack';
import path from 'path';

const HIGH_DEV_PORT = 49251; // high port to avoid conflicts

const mainConfig: WebpackConfiguration = {
  mode: 'development',
  entry: path.resolve(__dirname, 'src/main.ts'),
  target: 'electron-main',
  externals: ['electron'],
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: /node_modules/,
        use: {
          loader: 'ts-loader',
          options: { transpileOnly: true }
        }
      }
    ]
  },
  resolve: {
    extensions: ['.ts', '.js']
  }
};

const rendererConfig: WebpackConfiguration = {
  mode: 'development',
  target: 'web',
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        exclude: /node_modules/,
        use: {
          loader: 'ts-loader',
          options: { transpileOnly: true }
        }
      }
    ]
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.js']
  }
};

const config: ForgeConfig = {
  packagerConfig: {
    asar: true
  },
  plugins: [
    new WebpackPlugin({
      devServer: {
        port: HIGH_DEV_PORT
      },
      mainConfig,
      renderer: {
        config: rendererConfig,
        entryPoints: [
          {
            name: 'main_window',
            html: path.resolve(__dirname, 'src/renderer/index.html'),
            js: path.resolve(__dirname, 'src/renderer/renderer.tsx'),
            preload: {
              js: path.resolve(__dirname, 'src/preload.ts')
            }
          }
        ]
      }
    })
  ]
};

export default config;


