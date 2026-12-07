// Jenkinsfile cho Frontend ShopDA (React 18 + Vite 6)
// Job: FE/shopda-fe trên http://localhost:9090/ (Pipeline from SCM, repo FE-ECOMMERCE, nhánh master)
// Pipeline: kiểm tra môi trường -> cài dependency (npm ci) -> build (vite build) -> lưu artifact dist/

pipeline {
    agent any

    options {
        timestamps()
        timeout(time: 20, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '10', artifactNumToKeepStr: '5'))
        disableConcurrentBuilds()
    }

    parameters {
        string(name: 'VITE_GATEWAY_URL', defaultValue: 'http://localhost:8080',
               description: 'URL gốc của API Gateway, được nhúng vào bản build production')
    }

    environment {
        // Jenkins chạy qua Homebrew service nên PATH có thể thiếu thư mục của node/npm
        PATH = "/opt/homebrew/bin:/usr/local/bin:${env.PATH}"
        // Cache npm riêng trong workspace để không đụng tới ~/.npm của user
        npm_config_cache = "${env.WORKSPACE}/.npm-cache"
        CI = 'true'
    }

    stages {
        stage('Môi trường') {
            steps {
                sh '''
                    echo "Node: $(node --version)"
                    echo "npm : $(npm --version)"
                '''
            }
        }

        stage('Cài dependency') {
            steps {
                sh 'npm ci --no-audit --no-fund'
            }
        }

        stage('Build') {
            steps {
                // Biến môi trường ưu tiên hơn file .env nên tham số job sẽ ghi đè giá trị trong .env
                withEnv(["VITE_GATEWAY_URL=${params.VITE_GATEWAY_URL}"]) {
                    sh 'npm run build'
                }
            }
        }

        stage('Lưu artifact') {
            steps {
                archiveArtifacts artifacts: 'dist/**', fingerprint: true
            }
        }
    }

    post {
        success {
            echo "Build FE thành công. Tải dist/ trong mục Artifacts của build #${env.BUILD_NUMBER}."
        }
        failure {
            echo 'Build FE thất bại, xem log ở các stage phía trên.'
        }
    }
}
