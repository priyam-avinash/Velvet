import { useRef } from 'react';
import { GestureResponderEvent, PanResponder } from 'react-native';
import {
  useSharedValue,
  withSpring,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';

interface UseSwipeOptions {
  onSwipeRight?: () => void;
  onSwipeLeft?: () => void;
  threshold?: number;
}

export const useSwipe = ({
  onSwipeRight,
  onSwipeLeft,
  threshold = 85,
}: UseSwipeOptions) => {
  const translateX = useSharedValue(0);
  const startX = useRef(0);
  const dragging = useSharedValue(false);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        startX.current = e.nativeEvent.pageX;
        dragging.value = true;
      },
      onPanResponderMove: (e) => {
        translateX.value = e.nativeEvent.pageX - startX.current;
      },
      onPanResponderRelease: () => {
        dragging.value = false;
        const val = translateX.value;
        if (val > threshold && onSwipeRight) {
          runOnJS(onSwipeRight)();
        } else if (val < -threshold && onSwipeLeft) {
          runOnJS(onSwipeLeft)();
        }
        translateX.value = withSpring(0, { damping: 20, stiffness: 200 });
      },
    })
  ).current;

  return { translateX, dragging, panResponder };
};
