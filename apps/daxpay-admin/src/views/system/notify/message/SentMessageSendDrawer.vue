<script lang="ts" setup>
  import type { NotifyMessageSendParam } from '#/api/system/notify/message.api';

  import { reactive, ref, watch } from 'vue';

  import { $t } from '@vben/locales';

  import { MerchantSelect } from '@daxpay/ui-biz/components/merchant-select';
  import { UserSelect } from '@daxpay/ui-biz/components/user-select';

  import { userOptionLoader } from '#/api/iam/user.api';
  import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
  import { NotifyMessageApi } from '#/api/system/notify/message.api';
  import { useMessage } from '#/hooks/useMessage';

  const emit = defineEmits(['success']);

  const open = defineModel<boolean>('open', { default: false });

  const { message } = useMessage();

  // 提交中
  const submitting = ref(false);

  // 收件人类型选项(群发走公告, 此处不提供全部商户选项)
  const targetTypeOptions = [
    { label: $t('system.notify.message.targetMchAdmin'), value: 'MCH_ADMIN' },
    { label: $t('system.notify.message.targetUser'), value: 'USER' },
  ];

  // 重要程度选项
  const levelOptions = [
    { label: $t('system.notify.severityNormal'), value: 'normal' },
    { label: $t('system.notify.severityImportant'), value: 'important' },
  ];

  // 表单数据
  const formData = reactive<NotifyMessageSendParam>({
    targetType: 'MCH_ADMIN',
    targetNo: undefined,
    targetUserIds: [],
    title: '',
    content: '',
    link: '',
    level: 'normal',
  });

  // 抽屉打开时重置表单
  watch(
    () => open.value,
    (val) => {
      if (val) {
        formData.targetType = 'MCH_ADMIN';
        formData.targetNo = undefined;
        formData.targetUserIds = [];
        formData.title = '';
        formData.content = '';
        formData.link = '';
        formData.level = 'normal';
        submitting.value = false;
      }
    },
  );

  // 切换收件人类型时清空已选收件人
  watch(
    () => formData.targetType,
    () => {
      formData.targetNo = undefined;
      formData.targetUserIds = [];
    },
  );

  /**
   * 提交发送(收件人类型/收件人/标题/正文均需校验)
   */
  function handleSubmit() {
    if (!formData.targetType) {
      // 请选择收件人类型
      message.warning($t('system.notify.message.selectTargetType'));
      return;
    }
    if (formData.targetType === 'MCH_ADMIN' && !formData.targetNo) {
      // 请选择商户
      message.warning($t('system.notify.message.selectMch'));
      return;
    }
    if (formData.targetType === 'USER' && (!formData.targetUserIds || formData.targetUserIds.length === 0)) {
      // 请选择收件用户
      message.warning($t('system.notify.message.selectUsers'));
      return;
    }
    if (!formData.title.trim()) {
      // 请输入标题
      message.warning($t('system.notify.inputTitle'));
      return;
    }
    if (!formData.content.trim()) {
      // 请输入正文内容
      message.warning($t('system.notify.inputContent'));
      return;
    }
    submitting.value = true;
    NotifyMessageApi.send({
      targetType: formData.targetType,
      targetNo: formData.targetType === 'USER' ? undefined : formData.targetNo?.trim() || undefined,
      targetUserIds: formData.targetType === 'USER' ? formData.targetUserIds : undefined,
      title: formData.title.trim(),
      content: formData.content.trim(),
      link: formData.link?.trim() || undefined,
      level: formData.level,
    })
      .then((res) => {
        // 投递报告: 目标数与实际投递数不一致时(如超单次上限截断)按警告提示, 全量投递按成功提示
        const targetCount = res.data?.targetCount ?? 0;
        const deliveredCount = res.data?.deliveredCount ?? 0;
        if (targetCount === deliveredCount) {
          message.success($t('system.notify.message.sendSuccess', { count: deliveredCount }));
        } else {
          message.warning($t('system.notify.message.sendPartial', { target: targetCount, delivered: deliveredCount }));
        }
        open.value = false;
        emit('success');
      })
      .finally(() => {
        submitting.value = false;
      });
  }
</script>

<template>
  <a-drawer
    v-model:open="open"
    :title="$t('system.notify.message.sendDrawerTitle')"
    :default-size="560"
    :destroy-on-hidden="true"
  >
    <!-- 根元素内部第一层: 说明注释写在这里(模板根级禁止 HTML 注释) -->
    <a-form layout="vertical">
      <!-- 收件人类型 -->
      <a-form-item :label="$t('system.notify.message.targetType')" required>
        <a-radio-group v-model:value="formData.targetType" button-style="solid">
          <a-radio-button v-for="opt in targetTypeOptions" :key="opt.value" :value="opt.value">{{
            opt.label
          }}</a-radio-button>
        </a-radio-group>
      </a-form-item>
      <!-- 按类型切换的收件人选择器: 商户管理员选商户 / 指定用户多选 -->
      <a-form-item v-if="formData.targetType === 'MCH_ADMIN'" :label="$t('system.notify.message.mchField')" required>
        <MerchantSelect
          v-model="formData.targetNo"
          :loader="merchantOptionLoader"
          :include-disabled="false"
          :placeholder="$t('system.notify.message.inputMch')"
        />
      </a-form-item>
      <a-form-item v-else :label="$t('system.notify.message.usersField')" required>
        <UserSelect v-model="formData.targetUserIds" :loader="userOptionLoader" multiple />
      </a-form-item>
      <!-- 标题 -->
      <a-form-item :label="$t('system.notify.titleField')" required>
        <a-input
          v-model:value="formData.title"
          :maxlength="128"
          :placeholder="$t('system.notify.message.inputMsgTitle')"
          show-count
        />
      </a-form-item>
      <!-- 正文 -->
      <a-form-item :label="$t('system.notify.content')" required>
        <a-textarea
          v-model:value="formData.content"
          :maxlength="1000"
          :rows="5"
          :placeholder="$t('system.notify.inputContent')"
          show-count
        />
      </a-form-item>
      <!-- 跳转路径 -->
      <a-form-item :label="$t('system.notify.message.linkField')">
        <a-input
          v-model:value="formData.link"
          :maxlength="255"
          allow-clear
          :placeholder="$t('system.notify.message.inputLink')"
        />
      </a-form-item>
      <!-- 重要程度 -->
      <a-form-item :label="$t('system.notify.severity')">
        <a-radio-group v-model:value="formData.level" button-style="solid">
          <a-radio-button v-for="opt in levelOptions" :key="opt.value" :value="opt.value">{{
            opt.label
          }}</a-radio-button>
        </a-radio-group>
      </a-form-item>
    </a-form>
    <template #footer>
      <a-space>
        <a-button @click="open = false">{{ $t('common.cancel') }}</a-button>
        <a-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ $t('system.notify.message.send') }}
        </a-button>
      </a-space>
    </template>
  </a-drawer>
</template>
