// src/ai/toolConfirm.ts
// نافذة موافقة المستخدم على استدعاء أداة (Alert عادي علشان يكون ثابت). الإغلاق من غير اختيار = رفض.
import { Alert } from 'react-native';
import { translate } from '../i18n/translate';
import type { ToolSpec } from './toolRegistry';
import { toolArgSummary } from './tools';
import type { ToolCall } from './toolTypes';

export function confirmToolCall(spec: ToolSpec, call: ToolCall): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const arg = toolArgSummary(call);
    Alert.alert(translate('tool_confirm_title'), `${call.name}${arg ? `\n${arg}` : ''}`, [
      { text: translate('tool_confirm_no'), style: 'cancel', onPress: () => resolve(false) },
      { text: translate('tool_confirm_yes'), onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
