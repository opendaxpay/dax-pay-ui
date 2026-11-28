<script lang="ts" setup>
  import type { DevDebugConfig } from '#/api/system/dev-debug-config.api';

  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { DevDebugConfigApi } from '#/api/system/dev-debug-config.api';
  import { UrlConfigApi } from '#/api/system/url-config.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  defineOptions({ name: 'DevDebugConfigForm' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  const formRef = ref();
  const loading = ref(false);
  const saving = ref(false);
  // 地址连通性检查中
  const checking = ref(false);
  // 是否处于编辑状态
  const isEditing = ref(false);
  // 部署模式(生产模式整页只读)
  const deploymentMode = ref<'DEV' | 'PROD'>('DEV');
  // 表单数据(仅两个可编辑字段; 部署模式独立存放, 不随表单回传)
  const formState = ref<DevDebugConfig>({ mockAuthSimEnabled: false, mockChannelBaseUrl: '' });

  // 非生产才可编辑(外壳「编辑」按钮另由 MANAGE 权限控制)
  const editable = computed(() => deploymentMode.value !== 'PROD');

  onMounted(() => {
    loadConfig();
  });

  async function loadConfig() {
    loading.value = true;
    try {
      const { data } = await DevDebugConfigApi.get();
      if (data) {
        deploymentMode.value = data.deploymentMode === 'PROD' ? 'PROD' : 'DEV';
        formState.value = {
          mockAuthSimEnabled: data.mockAuthSimEnabled === true,
          mockChannelBaseUrl: data.mockChannelBaseUrl || '',
        };
      }
    } finally {
      loading.value = false;
    }
  }

  /**
   * 进入编辑模式(生产模式禁止)
   */
  function handleEdit() {
    if (!editable.value) {
      return;
    }
    isEditing.value = true;
    formRef.value?.clearValidate();
  }

  /**
   * 取消编辑, 重新加载数据
   */
  function handleCancel() {
    confirm({
      title: $t('common.confirm'),
      content: $t('common.confirmCancelContent'),
      okText: $t('common.okText'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        isEditing.value = false;
        await loadConfig();
        formRef.value?.clearValidate();
      },
    });
  }

  /**
   * 保存配置
   */
  function handleSave() {
    formRef.value
      ?.validate()
      .then(() => {
        confirm({
          title: $t('common.confirm'),
          content: $t('system.platform.devDebug.confirmSave'),
          okText: $t('common.okText'),
          cancelText: $t('common.cancelText'),
          onOk: async () => {
            saving.value = true;
            try {
              await DevDebugConfigApi.update({
                mockAuthSimEnabled: formState.value.mockAuthSimEnabled === true,
                // 留空回落内置默认地址
                mockChannelBaseUrl: formState.value.mockChannelBaseUrl || undefined,
              });
              message.success($t('common.saveSuccess'));
              isEditing.value = false;
              await loadConfig();
            } finally {
              saving.value = false;
            }
          },
        });
      })
      .catch(() => {});
  }

  /**
   * 恢复默认值(关闭模拟授权, mock 地址恢复内置默认)
   */
  function handleReset() {
    confirm({
      title: $t('common.confirm'),
      content: $t('system.platform.devDebug.resetConfirm'),
      okText: $t('common.okText'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        await DevDebugConfigApi.reset();
        message.success($t('system.platform.devDebug.resetSuccess'));
        await loadConfig();
      },
    });
  }

  /**
   * 检查 mock 子应用地址连通性
   */
  async function handleCheck() {
    const url = formState.value.mockChannelBaseUrl?.trim();
    if (!url) {
      message.warning($t('system.platform.devDebug.checkUrlRequired'));
      return;
    }
    checking.value = true;
    try {
      const { data } = await UrlConfigApi.check({ urlType: 'mock', url });
      if (data?.success) {
        const latency = data.latencyMs == null ? '' : ` (${data.latencyMs}ms)`;
        message.success(`${data.message || $t('system.platform.url.checkSuccess')}${latency}`);
      } else {
        message.error(data?.message || $t('system.platform.url.checkFailed'));
      }
    } finally {
      checking.value = false;
    }
  }

  // 供外壳 PageShell 常驻 header 渲染编辑操作(标题/描述由外壳 tabs 数据提供)
  defineExpose({
    isEditing,
    saving,
    handleEdit,
    handleCancel,
    handleSave,
  });
</script>

<template>
  <a-spin :spinning="loading" class="w-full">
    <!-- 生产模式只读提示 -->
    <div v-if="!editable" class="dev-debug-notice">
      <a-alert
        type="warning"
        show-icon
        :message="$t('system.platform.devDebug.prodTitle')"
        :description="$t('system.platform.devDebug.prodDescription')"
      />
    </div>

    <a-form ref="formRef" :model="formState" layout="vertical" class="module-form">
      <div class="config-section">
        <div class="config-section__title">{{ $t('system.platform.devDebug.sectionMock') }}</div>

        <!-- 模拟授权开关 -->
        <div class="config-item">
          <div class="config-item__main">
            <div class="config-item__label">{{ $t('system.platform.devDebug.mockAuthEnabled') }}</div>
            <div class="config-item__desc">{{ $t('system.platform.devDebug.mockAuthEnabledDesc') }}</div>
          </div>
          <a-switch
            v-model:checked="formState.mockAuthSimEnabled"
            :disabled="!isEditing || !editable"
          />
        </div>

        <!-- mock 子应用地址 -->
        <a-form-item name="mockChannelBaseUrl">
          <div class="config-item config-item--block">
            <div class="config-item__main">
              <div class="config-item__label">{{ $t('system.platform.devDebug.mockChannelBaseUrl') }}</div>
              <div class="config-item__desc">{{ $t('system.platform.devDebug.mockChannelBaseUrlDesc') }}</div>
            </div>
            <div class="url-field">
              <a-input
                v-model:value="formState.mockChannelBaseUrl"
                :disabled="!isEditing || !editable"
                :placeholder="$t('system.platform.devDebug.inputMockChannelBaseUrl')"
              />
              <a-button type="primary" :loading="checking" :disabled="!editable" @click="handleCheck">
                {{ $t('system.platform.devDebug.check') }}
              </a-button>
            </div>
          </div>
        </a-form-item>

        <!-- 恢复默认值: 只读态 + 非生产 + 有管理权限时展示 -->
        <div v-if="!isEditing && editable && hasPermission(PermCodes.System.PlatformConfig.MANAGE)" class="reset-row">
          <a-button type="link" danger @click="handleReset">
            {{ $t('system.platform.devDebug.reset') }}
          </a-button>
        </div>
      </div>
    </a-form>
  </a-spin>
</template>

<style scoped>
  .dev-debug-notice {
    margin-bottom: 16px;
  }

  /* 地址行: 输入框 + 连通性检查按钮(config-* 与 module-* 公共样式随 PageShell 引入) */
  .url-field {
    display: flex;
    gap: 8px;
    width: 100%;
    margin-top: 4px;
  }

  .url-field :deep(.ant-input) {
    flex: 1;
  }

  .reset-row {
    display: flex;
    justify-content: flex-end;
  }
</style>
