// src/ai/toolConfirm.ts
// نافذة موافقة المستخدم على استدعاء أداة (Alert عادي علشان يكون ثابت). الإغلاق من غير اختيار = رفض.
// أمر الطرفية بيظهر كامل (لحد 800 حرف) علشان المستخدم يشوف بالظبط إيه الي هيتنفّذ.
import { Alert } from 'react-native';
import { translate } from '../i18n/translate';
import type { ToolSpec } from './toolRegistry';
import { toolArgSummary } from './tools';
import type { ToolCall } from './toolTypes';

const MAX_SHOWN = 800;

export function confirmToolCall(spec: ToolSpec, call: ToolCall): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const cmd = typeof call.args.command === 'string' ? call.args.command : '';
    const arg = cmd ? (cmd.length > MAX_SHOWN ? cmd.slice(0, MAX_SHOWN) + '…' : cmd) : toolArgSummary(call);
    Alert.alert(
      translate('tool_confirm_title'),
      `${call.name}${arg ? `\n${arg}` : ''}`,
      [
        { text: translate('tool_confirm_no'), style: 'cancel', onPress: () => resolve(false) },
        { text: translate('tool_confirm_yes'), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
