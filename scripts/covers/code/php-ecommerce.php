 function FetchRecords($table_name,$offset,$total_record_on_page){
    global $conn;
    $sql="SELECT * FROM $table_name LIMIT $offset,$total_record_on_page";
    $result=mysqli_query($conn,$sql);
//    echo var_dump($)
    return $result;
}


function pagination($table_name,$total_record_on_page){
    global $conn;
    $sql="SELECT * FROM $table_name ";
    $result=mysqli_query($conn,$sql);
    $rows=mysqli_num_rows($result);
    $pages=ceil($rows/$total_record_on_page);
    // echo $pages;
    return $pages;
    
}
// echo pagination('categories');

function getRecordCount($table_name){
