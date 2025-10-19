import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';

type Mode = 'focus' | 'rest';

const ORANGE = '#FF4D0A';
const DARK = '#000000';
const GREY = '#2B2B2B';
const LIGHT_GREY = '#8E8E93';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function formatMsAsMMSS(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${pad(minutes)}:${pad(seconds)}`;
}

export default function PomodoroScreen() {
  const [mode, setMode] = useState<Mode>('focus');
  const [isRunning, setIsRunning] = useState(false);
  const [focusElapsedMs, setFocusElapsedMs] = useState(0);
  const [restRemainingMs, setRestRemainingMs] = useState(0);

  const focusStartRef = useRef<number | null>(null);
  const restEndRef = useRef<number | null>(null);

  // Derived: suggested rest time (1/4 of focus)
  const suggestedRestMs = useMemo(() => Math.floor(focusElapsedMs / 4), [focusElapsedMs]);

  // Tick for focus or rest depending on mode
  useEffect(() => {
    if (!isRunning) return;
    let intervalId: NodeJS.Timeout | null = null;

    if (mode === 'focus' && focusStartRef.current != null) {
      intervalId = setInterval(() => {
        setFocusElapsedMs(Date.now() - (focusStartRef.current as number));
      }, 250);
    } else if (mode === 'rest' && restEndRef.current != null) {
      intervalId = setInterval(() => {
        const remaining = (restEndRef.current as number) - Date.now();
        setRestRemainingMs(Math.max(0, remaining));
        if (remaining <= 0) {
          clearInterval(intervalId as NodeJS.Timeout);
          setIsRunning(false);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      }, 250);
    }

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [isRunning, mode]);

  function handleToggle(next: Mode) {
    if (isRunning) return; // prevent switching modes while a timer is running
    setMode(next);
  }

  async function startFocus() {
    setMode('focus');
    setFocusElapsedMs(0);
    focusStartRef.current = Date.now();
    setIsRunning(true);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }

  async function stopFocusAndStartRest() {
    if (focusStartRef.current == null) return;
    const totalMs = Date.now() - focusStartRef.current;
    setFocusElapsedMs(totalMs);

    const restMs = Math.floor(totalMs / 4);
    setMode('rest');
    setRestRemainingMs(restMs);
    if (restMs > 0) {
      restEndRef.current = Date.now() + restMs;
      setIsRunning(true);
    } else {
      setIsRunning(false);
    }
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  function skipRest() {
    setIsRunning(false);
    setMode('focus');
    setRestRemainingMs(0);
    restEndRef.current = null;
  }

  const isFocus = mode === 'focus';
  const mainTimerText = isFocus ? formatMsAsMMSS(focusElapsedMs) : formatMsAsMMSS(restRemainingMs);

  const primaryButtonLabel = isFocus
    ? isRunning
      ? 'Stop Focus'
      : 'Start Focus'
    : isRunning
    ? 'Skip Rest'
    : 'Start Focus';

  function onPrimaryPress() {
    if (isFocus) {
      if (isRunning) {
        stopFocusAndStartRest();
      } else {
        startFocus();
      }
    } else {
      if (isRunning) {
        skipRest();
      } else {
        startFocus();
      }
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Segmented toggle */}
        <View style={styles.segmentWrapper}>
          <Pressable
            disabled={isRunning}
            onPress={() => handleToggle('focus')}
            style={[styles.segment, isFocus ? styles.segmentActive : styles.segmentInactive]}
          >
            <Text style={[styles.segmentText, isFocus ? styles.segmentTextActive : styles.segmentTextInactive]}>Focus</Text>
          </Pressable>
          <Pressable
            disabled={isRunning}
            onPress={() => handleToggle('rest')}
            style={[styles.segment, !isFocus ? styles.segmentActive : styles.segmentInactive]}
          >
            <Text style={[styles.segmentText, !isFocus ? styles.segmentTextActive : styles.segmentTextInactive]}>Rest</Text>
          </Pressable>
        </View>

        {/* Timer */}
        <Text style={styles.timerText}>{mainTimerText}</Text>

        {/* Rest preview */}
        <Text style={styles.subtleText}>
          Your <Text style={styles.accent}>rest</Text> time will be:
        </Text>
        <Text style={styles.previewText}>
          {suggestedRestMs > 0 ? formatMsAsMMSS(suggestedRestMs) : '--:--'}
        </Text>

        {/* Primary control */}
        {isFocus && isRunning ? (
          <SlideToAction label="Slide to stop Focus" onSlideComplete={stopFocusAndStartRest} />
        ) : (
          <Pressable onPress={onPrimaryPress} style={({ pressed }) => [styles.primaryButton, pressed && { opacity: 0.9 }]}>
            <Text style={styles.primaryButtonLabel}>{primaryButtonLabel}</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

type SlideToActionProps = {
  label: string;
  onSlideComplete: () => void;
};

function SlideToAction({ label, onSlideComplete }: SlideToActionProps) {
  const trackWidthRef = useRef(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const [maxTranslateX, setMaxTranslateX] = useState(0);

  const THUMB_SIZE = 40;
  const TRACK_PADDING = 8;

  function handleTrackLayout(e: any) {
    const width = e.nativeEvent.layout.width as number;
    trackWidthRef.current = width;
    const max = Math.max(0, width - TRACK_PADDING * 2 - THUMB_SIZE);
    setMaxTranslateX(max);
  }

  function resetThumb() {
    Animated.timing(translateX, {
      toValue: 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }

  function completeSlide() {
    Animated.timing(translateX, {
      toValue: maxTranslateX,
      duration: 120,
      useNativeDriver: true,
    }).start(() => {
      onSlideComplete();
      translateX.setValue(0);
    });
  }

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          // Keep current value as offset so movement is relative
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (translateX as any).setOffset?.((translateX as any)._value || 0);
        },
        onPanResponderMove: (_, gesture) => {
          const next = Math.min(Math.max(0, gesture.dx), maxTranslateX);
          translateX.setValue(next);
        },
        onPanResponderRelease: (_, gesture) => {
          translateX.flattenOffset();
          const passed = (gesture.dx || 0) >= maxTranslateX * 0.65;
          if (passed) {
            completeSlide();
          } else {
            resetThumb();
          }
        },
        onPanResponderTerminate: () => {
          translateX.flattenOffset();
          resetThumb();
        },
      }),
    [maxTranslateX]
  );

  return (
    <View style={styles.sliderContainer} onLayout={handleTrackLayout}>
      <Text style={styles.sliderLabel} numberOfLines={1}>
        {label}
      </Text>
      <Animated.View
        style={[styles.sliderThumb, { transform: [{ translateX }] }]}
        {...panResponder.panHandlers}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Text style={styles.sliderThumbIcon}>{'»'}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DARK,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    gap: 16,
  },
  segmentWrapper: {
    flexDirection: 'row',
    backgroundColor: GREY,
    borderRadius: 24,
    padding: 4,
  },
  segment: {
    paddingVertical: 8,
    paddingHorizontal: 24,
    borderRadius: 20,
  },
  segmentActive: {
    backgroundColor: ORANGE,
  },
  segmentInactive: {
    backgroundColor: 'transparent',
  },
  segmentText: {
    fontSize: 16,
    fontWeight: '700',
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  segmentTextInactive: {
    color: '#D0D0D0',
  },
  timerText: {
    fontSize: 96,
    lineHeight: 100,
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: 2,
  },
  subtleText: {
    marginTop: 8,
    color: LIGHT_GREY,
    fontSize: 14,
    fontWeight: '600',
  },
  accent: {
    color: ORANGE,
    fontWeight: '800',
  },
  previewText: {
    color: ORANGE,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 2,
  },
  primaryButton: {
    marginTop: 8,
    backgroundColor: ORANGE,
    paddingVertical: 16,
    paddingHorizontal: 28,
    borderRadius: 90,
    width: '85%',
    alignItems: 'center',
  },
  primaryButtonLabel: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  sliderContainer: {
    marginTop: 8,
    width: '85%',
    height: 52,
    backgroundColor: GREY,
    borderRadius: 99,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  sliderLabel: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: '#C7C7CC',
    fontSize: 16,
    fontWeight: '700',
  },
  sliderThumb: {
    position: 'absolute',
    left: 8,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ORANGE,
    alignItems: 'center',
    justifyContent: 'center',
    // subtle shadow for depth
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  sliderThumbIcon: {
    color: '#1A1A1A',
    fontSize: 20,
    fontWeight: '900',
  },
});
