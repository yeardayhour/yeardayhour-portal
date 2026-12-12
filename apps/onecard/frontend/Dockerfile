FROM nginx:alpine
COPY dist /usr/share/nginx/html/onecard
RUN chmod -R 755 /usr/share/nginx/html/onecard
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
