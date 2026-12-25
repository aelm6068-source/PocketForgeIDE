import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { generateQrCode } from '../utils/qrCode';

const QUIET_ZONE_MODULES = 4;

type BlackRun = {
  row: number;
  start: number;
  length: number;
};

type Props = {
  value: string;
  size: number;
};

export function buildQrBlackRuns(matrix: readonly (readonly boolean[])[]): BlackRun[] {
  const runs: BlackRun[] = [];
  for (let row = 0; row < matrix.length; row++) {
    let column = 0;
    while (column < matrix[row].length) {
      if (!matrix[row][column]) {
        column += 1;
        continue;
      }
      const start = column;
      while (column < matrix[row].length && matrix[row][column]) column += 1;
      runs.push({ row, start, length: column - start });
    }
  }
  return runs;
}

export default function QrCode({ value, size }: Props) {
  const matrix = useMemo(() => generateQrCode(value), [value]);
  const runs = useMemo(() => (matrix ? buildQrBlackRuns(matrix) : []), [matrix]);

  if (!matrix || matrix.length === 0 || size <= 0) return null;

  const moduleSize = size / (matrix.length + QUIET_ZONE_MODULES * 2);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="QR code"
      style={[styles.container, { width: size, height: size }]}
    >
      {runs.map(({ row, start, length }) => (
        <View
          key={`${row}-${start}`}
          style={[
            styles.blackRun,
            {
              left: (QUIET_ZONE_MODULES + start) * moduleSize,
              top: (QUIET_ZONE_MODULES + row) * moduleSize,
              width: length * moduleSize,
              height: moduleSize,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    direction: 'ltr',
  },
  blackRun: {
    position: 'absolute',
    backgroundColor: '#000000',
  },
});
