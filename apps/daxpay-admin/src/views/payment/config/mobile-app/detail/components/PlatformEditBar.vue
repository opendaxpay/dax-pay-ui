<script lang="ts" setup>
  import { $t } from '@vben/locales';

  /**
   * 平台配置页签右侧编辑操作条
   *
   * 非编辑态仅显示「编辑」; 编辑态显示「取消/保存」; 无管理权限时只保留取消。
   */
  const props = defineProps<{
    /** 是否有移动端应用管理权限(无权限隐藏编辑/保存) */
    canManage: boolean;
    /** 平台不可用(整体隐藏) */
    disabled?: boolean;
    /** 是否处于编辑状态 */
    editing: boolean;
    /** 保存中 */
    saving: boolean;
  }>();

  const emit = defineEmits<{
    /** 进入编辑 */
    (e: 'edit'): void;
    /** 取消编辑 */
    (e: 'cancel'): void;
    /** 保存 */
    (e: 'save'): void;
  }>();
</script>

<template>
  <a-space v-if="!props.disabled">
    <template v-if="!props.editing">
      <a-button v-if="props.canManage" type="primary" @click="emit('edit')">
        {{ $t('common.edit') }}
      </a-button>
    </template>
    <template v-else>
      <a-button @click="emit('cancel')">
        {{ $t('common.cancel') }}
      </a-button>
      <a-button v-if="props.canManage" type="primary" :loading="props.saving" @click="emit('save')">
        {{ $t('common.save') }}
      </a-button>
    </template>
  </a-space>
</template>
