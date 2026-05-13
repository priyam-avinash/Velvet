import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { captureException } from '../lib/sentry';
import { C } from '../constants/colors';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Top-level error boundary. Wrap App.tsx root so a render error in any screen
 * doesn't white-screen the whole app. Reports to Sentry and shows a calm,
 * brand-aligned recovery UI.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    captureException(error, { componentStack: info.componentStack });
  }

  reset = () => this.setState({ hasError: false, error: null });

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <View style={styles.root}>
        <Text style={styles.glyph}>◈</Text>
        <Text style={styles.title}>Something slipped</Text>
        <Text style={styles.body}>
          A small fault. We've logged it quietly.
        </Text>
        <TouchableOpacity style={styles.btn} onPress={this.reset}>
          <Text style={styles.btnText}>Try again</Text>
        </TouchableOpacity>
        {__DEV__ && this.state.error && (
          <Text style={styles.devError} numberOfLines={6}>
            {String(this.state.error.stack ?? this.state.error.message)}
          </Text>
        )}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 14,
  },
  glyph: {
    fontFamily: 'CormorantGaramond-Light',
    fontSize: 48,
    color: C.gold,
    marginBottom: 8,
  },
  title: {
    fontFamily: 'CormorantGaramond-Light',
    fontSize: 26,
    color: C.cream,
    letterSpacing: 0.5,
  },
  body: {
    fontFamily: 'DMSans',
    fontSize: 12,
    color: C.muted,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 260,
  },
  btn: {
    marginTop: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.borderGold,
    backgroundColor: C.goldDim,
  },
  btnText: {
    fontFamily: 'DMSans-Medium',
    fontSize: 11,
    color: C.goldLight,
    letterSpacing: 1,
  },
  devError: {
    marginTop: 24,
    fontFamily: 'Courier',
    fontSize: 9,
    color: C.muted,
    opacity: 0.5,
    textAlign: 'left',
  },
});
