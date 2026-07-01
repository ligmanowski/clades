Sakai is an application template for Vue based on the [create-vue](https://github.com/vuejs/create-vue), the recommended way to start a Vite-powered Vue projects.

Visit the [documentation](https://sakai.primevue.org/documentation) to get started.

### Prerequisites

1. **Download and Install Node.js and npm**  
   Download the latest LTS version of Node.js, which includes npm, from the official website:  
   👉 [https://nodejs.org/en/download](https://nodejs.org/en/download)

2. **Verify Installation**  
   After installation, open a terminal and run the following commands to ensure Node.js and npm are correctly installed:

    ```bash
    node --version
    npm -v
    ```

3. **Install application**
   After installation, open a terminal inside finance/finance.frontend/bee-vue/ folder and run the following commands to prepare and run application:

    ```bash
    npm install -g vite
    npm install -g serve
    npm install
    Remove-Item .\dist\ -Recurse -Force
    npm run build
    serve -s dist
    ```

4. **Restore WSL**
   New-Item -ItemType Directory -Path "D:\WSL\Ubuntu" -Force | Out-Null

# Import as "Ubuntu-22.04" again, or pick a new name

    ```bash
        wsl --import Ubuntu-22.04 "D:\WSL\Ubuntu" "X:\Backups\ubuntu-microk8s.tar" --version 2
    ```
