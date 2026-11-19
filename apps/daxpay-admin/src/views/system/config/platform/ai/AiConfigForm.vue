<script lang="ts" setup>
  import { computed, onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { type AiConfig, AiConfigApi } from '#/api/system/ai-config.api';
  import { useMessage } from '#/hooks/useMessage';

  const { confirm, message } = useMessage();

  // 默认模型
  const DEFAULT_MODEL = 'glm-4.7';
  // 默认采样温度
  const DEFAULT_TEMPERATURE = 0.7;

  const formRef = ref();
  const loading = ref(false);
  const saving = ref(false);
  // 连通性测试中
  const checking = ref(false);
  // 是否处于编辑状态
  const isEditing = ref(false);
  // 已保存的 API Key 掩码值(仅用于提示, 不回填输入框, 避免掩码被当作真实密钥保存)
  const maskedApiKey = ref('');
  // 表单数据
  const formState = ref<AiConfig>({
    baseUrl: '',
    apiKey: '',
    model: DEFAULT_MODEL,
    temperature: DEFAULT_TEMPERATURE,
  });

  // 表单校验规则
  const formRules = {
    // 服务端点
    baseUrl: [
      { required: true, message: $t('system.platform.ai.inputBaseUrl') },
      {
        validator: (_rule: any, value: string) => {
          // 服务端点须带 http(s) 协议前缀, 否则后端无法正常发起请求
          if (value && !/^https?:\/\//.test(value.trim())) {
            return Promise.reject(new Error($t('system.platform.ai.baseUrlSchemeInvalid')));
          }
          return Promise.resolve();
        },
      },
    ],
    // API 密钥: 从未保存过时必填, 已保存过时留空表示保持原值
    apiKey: [
      {
        validator: (_rule: any, value: string) => {
          if (!value && !maskedApiKey.value) {
            return Promise.reject(new Error($t('system.platform.ai.inputApiKey')));
          }
          return Promise.resolve();
        },
      },
    ],
    // 模型名称
    model: [{ required: true, message: $t('system.platform.ai.inputModel') }],
  };

  // API Key 输入框占位: 已保存密钥时提示留空保持不变
  const apiKeyPlaceholder = computed(() =>
    maskedApiKey.value ? $t('system.platform.ai.apiKeyKeepPlaceholder') : $t('system.platform.ai.inputApiKey'),
  );

  // 测试连接按钮文案(响应式, 随语言切换更新)
  const checkText = computed(() => $t('system.platform.ai.check'));

  onMounted(() => {
    loadConfig();
  });

  /**
   * 加载 AI 配置
   */
  async function loadConfig() {
    loading.value = true;
    try {
      const { data } = await AiConfigApi.get();
      maskedApiKey.value = data?.apiKey ?? '';
      formState.value = {
        baseUrl: data?.baseUrl ?? '',
        // 密钥掩码值不回填输入框, 只展示在提示文案中
        apiKey: '',
        model: data?.model || DEFAULT_MODEL,
        temperature: data?.temperature ?? DEFAULT_TEMPERATURE,
      };
    } finally {
      loading.value = false;
    }
  }

  /**
   * 进入编辑模式
   */
  function handleEdit() {
    isEditing.value = true;
    formRef.value?.clearValidate();
  }

  /**
   * 取消编辑，重新加载数据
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
   * 组装提交数据(密钥留空表示保持原值, 温度留空按 0.7 处理)
   */
  function buildPayload(): AiConfig {
    return {
      baseUrl: (formState.value.baseUrl ?? '').trim(),
      apiKey: (formState.value.apiKey ?? '').trim(),
      model: (formState.value.model ?? '').trim(),
      temperature: formState.value.temperature ?? DEFAULT_TEMPERATURE,
    };
  }

  /**
   * 保存配置
   */
  function handleSave() {
    formRef.value
      ?.validate()
      .then(() => {
        confirm({
          cancelText: $t('common.cancelText'),
          content: $t('system.platform.ai.confirmSaveContent'),
          okText: $t('common.okText'),
          onOk: async () => {
            saving.value = true;
            try {
              await AiConfigApi.update(buildPayload());
              message.success($t('common.saveSuccess'));
              isEditing.value = false;
              // 重新加载以获取最新数据(密钥重新以掩码形式回显)
              await loadConfig();
            } finally {
              saving.value = false;
            }
          },
          title: $t('common.confirm'),
        });
      })
      .catch(() => {});
  }

  /**
   * 测试 AI 服务连通性
   *
   * 使用表单当前值发起探测, 密钥留空时后端用已保存密钥合并探测。
   */
  async function handleCheck() {
    checking.value = true;
    try {
      const { data } = await AiConfigApi.check(buildPayload());
      if (data?.success) {
        // 成功提示附带响应耗时
        const latency = data.latency == null ? '' : ` (${data.latency}ms)`;
        message.success(`${data.message || $t('system.platform.ai.checkSuccess')}${latency}`);
      } else {
        message.error(data?.message || $t('system.platform.ai.checkFailed'));
      }
    } finally {
      checking.value = false;
    }
  }

  // 供外壳 PageShell 常驻 header 渲染编辑与测试连接操作(标题/描述由外壳 tabs 数据提供)
  defineExpose({
    isEditing,
    saving,
    // 测试连接: 编辑/只读均可, 常驻 header 操作区
    checking,
    checkText,
    handleCheck,
    handleEdit,
    handleCancel,
    handleSave,
  });
</script>

<template>
  <a-spin :spinning="loading" class="w-full">
    <a-form ref="formRef" :model="formState" :rules="formRules" layout="vertical" class="module-form">
      <div class="config-section">
        <!-- 国际化：基础配置 -->
        <div class="config-section__title">{{ $t('system.platform.ai.section.basic') }}</div>

        <div class="config-grid">
          <a-form-item name="baseUrl">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <!-- 服务端点 -->
                <div class="config-item__label">
                  {{ $t('system.platform.ai.baseUrl') }}
                  <!-- 悬浮提示: 兼容接口地址说明 -->
                  <a-tooltip :title="$t('system.platform.ai.baseUrlDesc')">
                    <IconifyIcon
                      icon="ant-design:question-circle-outlined"
                      class="ml-1 cursor-help text-muted-foreground"
                    />
                  </a-tooltip>
                </div>
                <!-- 国际化：服务端点说明 -->
                <div class="config-item__desc">{{ $t('system.platform.ai.baseUrlDesc') }}</div>
              </div>
              <!-- 国际化：请输入服务端点 -->
              <a-input
                v-model:value="formState.baseUrl"
                :disabled="!isEditing"
                :placeholder="$t('system.platform.ai.inputBaseUrl')"
              />
            </div>
          </a-form-item>

          <a-form-item name="model">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <!-- 模型名称 -->
                <div class="config-item__label">{{ $t('system.platform.ai.model') }}</div>
                <!-- 国际化：模型名称说明 -->
                <div class="config-item__desc">{{ $t('system.platform.ai.modelDesc') }}</div>
              </div>
              <!-- 国际化：请输入模型名称 -->
              <a-input
                v-model:value="formState.model"
                :disabled="!isEditing"
                :placeholder="$t('system.platform.ai.inputModel')"
              />
            </div>
          </a-form-item>
        </div>

        <div class="config-grid">
          <a-form-item name="apiKey">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <!-- API 密钥 -->
                <div class="config-item__label">{{ $t('system.platform.ai.apiKey') }}</div>
                <!-- 国际化：API 密钥说明 -->
                <div class="config-item__desc">{{ $t('system.platform.ai.apiKeyDesc') }}</div>
                <!-- 已保存的密钥掩码(仅展示, 不回填输入框) -->
                <div v-if="maskedApiKey" class="config-item__desc">
                  {{ $t('system.platform.ai.apiKeySaved', { key: maskedApiKey }) }}
                </div>
              </div>
              <!-- 国际化：API 密钥占位(已保存时提示留空保持原值) -->
              <a-input-password
                v-model:value="formState.apiKey"
                :disabled="!isEditing"
                :placeholder="apiKeyPlaceholder"
              />
            </div>
          </a-form-item>

          <a-form-item name="temperature">
            <div class="config-item config-item--block">
              <div class="config-item__main">
                <!-- 采样温度 -->
                <div class="config-item__label">
                  {{ $t('system.platform.ai.temperature') }}
                  <!-- 悬浮提示: 温度取值与默认值说明 -->
                  <a-tooltip :title="$t('system.platform.ai.temperatureDesc')">
                    <IconifyIcon
                      icon="ant-design:question-circle-outlined"
                      class="ml-1 cursor-help text-muted-foreground"
                    />
                  </a-tooltip>
                </div>
                <!-- 国际化：温度说明 -->
                <div class="config-item__desc">{{ $t('system.platform.ai.temperatureDesc') }}</div>
              </div>
              <div class="number-field">
                <!-- 国际化：留空默认 0.7 -->
                <a-input-number
                  v-model:value="formState.temperature"
                  :disabled="!isEditing"
                  :placeholder="$t('system.platform.ai.inputTemperature')"
                  :min="0"
                  :max="2"
                  :precision="1"
                  :step="0.1"
                  style="width: 180px"
                />
              </div>
            </div>
          </a-form-item>
        </div>
      </div>
    </a-form>
  </a-spin>
</template>
