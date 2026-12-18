import { createApp } from "vue";
import App from "./App.vue";
import router from "./router";
import "./style.css";
import { initialize } from "./stores/state";

async function bootstrap() {
  await initialize();
  createApp(App).use(router).mount("#app");
}

void bootstrap();
